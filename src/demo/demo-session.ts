/** The running demo: its house, what is on show, and what the visitor changed. */

import { snapshot } from "solid-js";
import type { Clock } from "@glasshome/widget-contract/clock";
import { mergeEntities } from "../core/merge";
import { state } from "../core/store";
import type { HassEntity } from "../core/types";
import { extractDomain } from "../core/types";
import { bulkAppendHistoryPoints, type HistoryPoint } from "../history/points";
import type { GeneratedHouse } from "./house/generate";
import { HOUSE } from "./house/house";
import { KINDS } from "./kinds";
import { POSES } from "./kinds/poses";
import type { Projection, ServiceCall } from "./kinds/types";
import { appendCapped, appendLog, demoStorage, type LoggedCall, pruneLog } from "./sim/log";
import { createDemoModel, type DemoModel, type HoldUntil } from "./sim/model";
import { createDriver } from "./sim/schedule";
import { getWorld, type World } from "./world/world";

interface Published {
  projection: Projection;
  wallMs: number;
}

export interface DemoSession {
  generated: GeneratedHouse;
  model: DemoModel;
  live: boolean;
  startMs: number;
  wallStartMs: number;
  speed: number;
  published: Map<string, Published>;
  publishMs: Map<string, number>;
  log: LoggedCall[];
  persist: boolean;
  time: Clock;
}

const FINE_STEP_MS = 1000;
const COARSE_STEP_MS = 60_000;
const FINE_GAP_MS = 120_000;
const COARSE_GAP_MS = 6 * 3_600_000;
const LONG_STEP_MS = 300_000;

const VISITOR_HOLDS: Partial<Record<string, HoldUntil>> = {
  light: "boundary",
  switch: "boundary",
  fan: "boundary",
  climate: "event",
  lock: "event",
  cover: "event",
  water_heater: "event",
};

let session: DemoSession | null = null;
let contextCounter = 0;

export function runSession(next: DemoSession | null): void {
  session = next;
}

/** Internal: the running demo model; none while no demo is on. */
export function demoModel(): DemoModel | null {
  return session?.model ?? null;
}

/** Internal: visitor calls applied this session, for persistence and history replay. */
export function demoCallLog(): readonly LoggedCall[] {
  return session?.log ?? [];
}

/** Internal: a fresh model for history replay, built exactly like the running one but starting at `startMs`. */
export function demoReplayModel(startMs: number): DemoModel | null {
  const s = session;
  if (!s) return null;
  return buildModel(s.generated, startMs, getWorld(), true);
}

function catchUp(model: DemoModel, simMs: number): void {
  const gap = simMs - model.nowMs;
  model.advanceTo(
    simMs,
    gap <= FINE_GAP_MS ? FINE_STEP_MS : gap <= COARSE_GAP_MS ? COARSE_STEP_MS : LONG_STEP_MS,
  );
}

// Past the coarse bound (a slept laptop, a fast demo-speed) the house resettles at the target instead of stepping.
function advanceSession(s: DemoSession, simMs: number): void {
  if (!Number.isFinite(simMs)) return;
  if (simMs - s.model.nowMs > COARSE_GAP_MS) {
    s.log = pruneLog(s.log, simMs);
    s.model = replayedModel(s.generated, getWorld(), s.log, simMs);
    return;
  }
  catchUp(s.model, simMs);
}

/** Builds from the oldest logged call, replays each with holds, catches up to `targetMs`. */
export function replayedModel(
  generated: GeneratedHouse,
  world: World,
  log: readonly LoggedCall[],
  targetMs: number,
): DemoModel {
  const oldest = log[0];
  const model = buildModel(generated, oldest ? Math.min(oldest.simMs, targetMs) : targetMs, world);
  for (const entry of log) {
    catchUp(model, entry.simMs);
    model.dispatch(entry.call);
    applyVisitorHolds(model, entry.call.entityIds);
  }
  catchUp(model, targetMs);
  return model;
}

/** What a visitor sets stays set for a while; the house's day does not undo it. */
export function applyVisitorHolds(model: DemoModel, entityIds: string[]): void {
  for (const entityId of entityIds) {
    const until = VISITOR_HOLDS[extractDomain(entityId)];
    if (until) model.hold(entityId, until);
  }
}

// ============================================
// PROJECTION → STORE
// ============================================

function nextContext(): HassEntity["context"] {
  contextCounter += 1;
  return { id: `demo-${contextCounter}`, parent_id: null, user_id: null };
}

function buildModel(
  generated: GeneratedHouse,
  startMs: number,
  world: World,
  lazyTicks = false,
): DemoModel {
  return createDemoModel(generated.devices, KINDS, {
    startMs,
    world,
    lazyTicks,
    poses: POSES,
    driver: () => createDriver(HOUSE, generated, world),
  });
}

function attributesOf(
  generated: GeneratedHouse,
  entityId: string,
  p: Projection,
): Record<string, unknown> {
  return { friendly_name: generated.friendlyNames[entityId] ?? entityId, ...p.attributes };
}

/** The whole house as its first reading, with change ids starting over. */
export function firstReading(
  generated: GeneratedHouse,
  projections: Record<string, Projection>,
  iso: string,
) {
  contextCounter = 0;
  const entities: Record<string, HassEntity> = {};
  for (const [entityId, p] of Object.entries(projections)) {
    entities[entityId] = {
      entity_id: entityId,
      state: p.state,
      attributes: attributesOf(generated, entityId, p),
      last_changed: iso,
      last_updated: iso,
      context: nextContext(),
    };
  }
  return entities;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function sameProjection(a: Projection, b: Projection): boolean {
  if (a.state !== b.state) return false;
  const keys = Object.keys(a.attributes);
  if (keys.length !== Object.keys(b.attributes).length) return false;
  return keys.every((k) => k in b.attributes && sameValue(a.attributes[k], b.attributes[k]));
}

/** What reads differently since it was last published; a live entity waits out its own pace unless forced. */
function dueReadings(s: DemoSession, force: ReadonlySet<string>, wallMs: number) {
  return Object.entries(s.model.project()).filter(([entityId, p]) => {
    const last = s.published.get(entityId);
    if (!last) return true;
    if (sameProjection(last.projection, p)) return false;
    const early = s.live && wallMs - last.wallMs < (s.publishMs.get(entityId) ?? 0);
    return !early || force.has(entityId);
  });
}

function publish(s: DemoSession, force: ReadonlySet<string>): void {
  const wallMs = s.time.now();
  const due = dueReadings(s, force, wallMs);
  if (due.length === 0) return;

  const simMs = s.model.nowMs;
  const iso = new Date(simMs).toISOString();
  const luSeconds = Math.round(timeMapOf(s).toWall(simMs) / 1000);
  const points: HistoryPoint[] = [];
  const rows: Record<string, HassEntity> = {};
  for (const [entityId, p] of due) {
    const e = snapshot(state.entities[entityId]);
    const changed = e?.state !== p.state;
    rows[entityId] = {
      entity_id: entityId,
      state: p.state,
      attributes: attributesOf(s.generated, entityId, p),
      last_changed: e && !changed ? e.last_changed : iso,
      last_updated: iso,
      context: nextContext(),
    };
    s.published.set(entityId, { projection: p, wallMs });
    points.push({
      entityId,
      stateValue: p.state,
      attributes: p.attributes,
      lastUpdated: luSeconds,
      ...(changed ? { lastChanged: luSeconds } : {}),
    });
  }
  mergeEntities(rows);
  bulkAppendHistoryPoints(points);
}

/** Internal: advance the running demo to `simMs` and publish what changed. */
export function advanceDemoTo(simMs: number): void {
  const s = session;
  if (!s) return;
  advanceSession(s, simMs);
  publish(s, new Set());
}

function liveSimMs(s: DemoSession): number {
  return s.startMs + (s.time.now() - s.wallStartMs) * s.speed;
}

export interface DemoTimeMap {
  toSim(wallMs: number): number;
  toWall(simMs: number): number;
}

/** Internal: maps wall-clock instants to the session's sim clock; a pinned session's wall now is its model's now. */
export function demoTimeMap(): DemoTimeMap | null {
  return session ? timeMapOf(session) : null;
}

function timeMapOf(s: DemoSession): DemoTimeMap {
  const anchorWallMs = s.live ? s.wallStartMs : s.time.now();
  const anchorSimMs = s.live ? s.startMs : s.model.nowMs;
  const speed = s.live ? s.speed : 1;
  return {
    toSim: (wallMs) => anchorSimMs + (wallMs - anchorWallMs) * speed,
    toWall: (simMs) => anchorWallMs + (simMs - anchorSimMs) / speed,
  };
}

export function tickDemo(): void {
  const s = session;
  if (s?.live) advanceDemoTo(liveSimMs(s));
}

// ============================================
// SERVICE CALLS
// ============================================

function targetIds(target: { entity_id?: string | string[] }): string[] {
  if (Array.isArray(target.entity_id)) return target.entity_id;
  return target.entity_id ? [target.entity_id] : [];
}

export function applyDemoServiceCall(
  domain: string,
  service: string,
  serviceData: Record<string, unknown> = {},
  target: { entity_id?: string | string[] } = {},
): void {
  const s = session;
  if (!s) return;
  const entityIds = targetIds(target);
  if (entityIds.length === 0) return;
  if (s.live) advanceSession(s, liveSimMs(s));
  const call: ServiceCall = { domain, service, data: serviceData, entityIds };
  if (s.model.dispatch(call) === 0) return;
  applyVisitorHolds(s.model, entityIds);
  const entry = { simMs: s.model.nowMs, call };
  appendCapped(s.log, entry);
  if (s.persist) appendLog(demoStorage(), HOUSE.version, entry, s.time.now());
  publish(s, new Set(entityIds));
}
