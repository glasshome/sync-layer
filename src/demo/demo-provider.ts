/**
 * Demo Mode Provider
 *
 * Runs the simulated demo house and publishes its projection into the
 * SolidJS store, live against the wall clock or pinned at one instant.
 *
 * @packageDocumentation
 */

import { type Clock, systemClock, type TimerHandle } from "@glasshome/widget-contract/clock";
import { installDataSource } from "../core/data-source";
import { mergeEntities, mergeSlice } from "../core/merge";
import { setLocalState } from "../core/store";
import {
  demoModel,
  type DemoSession,
  firstReading,
  replayedModel,
  runSession,
  tickDemo,
} from "./demo-session";
import { demoSource } from "./demo-source";
import { generateHouse } from "./house/generate";
import { HOUSE } from "./house/house";
import { KINDS } from "./kinds";
import { clearLog, demoStorage, readLog } from "./sim/log";
import { calendarMs, liveCalendarDay, localTime } from "./world/local-time";
import { setWorld, worldFor } from "./world/world";

export type DemoClockOption = "live" | { pinned: string; seed: number; timeZone?: string };

export interface DemoHouseOptions {
  clock: DemoClockOption;
  search?: string;
  time?: Clock;
  /** Devices at rest in a named state, by primary entity id; needs a pinned clock. */
  poses?: Readonly<Record<string, string>>;
}

interface ResolvedClock {
  startMs: number;
  timeZone: string;
  seed: number;
  live: boolean;
  speed: number;
  /** The calendar day the house lives, when it is another than its start's own. */
  day?: string;
  /** Live with no `?demo-*` override: the only mode that reads or writes the visitor log. */
  persist: boolean;
}

const DEMO_HASS_URL = "https://demo.home-assistant.local";
const TICK_MS = 1000;
const MAX_SPEED = 3600;

let ticker: { handle: TimerHandle; time: Clock } | null = null;
let restoreSource: (() => void) | null = null;

// fallow-ignore-next-line unused-export -- index.ts calls it on the module it loads
export function isDemoMode(): boolean {
  return demoModel() !== null;
}

// ============================================
// CLOCK
// ============================================

function visitorTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface DemoOverrides {
  pinnedMs?: number;
  day?: string;
  seed?: number;
  speed?: number;
}

export function parseDemoOverrides(
  search: string,
  visitorZone: string,
  nowMs: number,
): DemoOverrides {
  const params = new URLSearchParams(search);
  const out: DemoOverrides = {};
  const time = TIME_PATTERN.exec(params.get("demo-time") ?? "");
  if (time) {
    const minutes = Number(time[1]) * 60 + Number(time[2]);
    out.pinnedMs = localTime(nowMs, visitorZone).midnightMs + minutes * 60_000;
  }
  const day = params.get("demo-day");
  if (day && DAY_PATTERN.test(day) && !Number.isNaN(Date.parse(day))) out.day = day;
  const seed = params.get("demo-seed");
  if (seed && /^\d+$/.test(seed)) out.seed = Number(seed);
  const speed = Number(params.get("demo-speed") ?? Number.NaN);
  if (Number.isFinite(speed) && speed > 0) out.speed = Math.min(speed, MAX_SPEED);
  return out;
}

function resolveClock(opts: DemoHouseOptions, time: Clock): ResolvedClock {
  const clock = opts.clock;
  if (clock === "live" && opts.poses) throw new Error("demo: poses need a pinned clock");
  if (clock !== "live") {
    const startMs = Date.parse(clock.pinned);
    if (Number.isNaN(startMs)) throw new Error(`invalid demo pinned time: ${clock.pinned}`);
    return {
      startMs,
      timeZone: clock.timeZone ?? "UTC",
      seed: clock.seed,
      live: false,
      speed: 0,
      persist: false,
    };
  }
  const timeZone = visitorTimeZone();
  const nowMs = time.now();
  const o = parseDemoOverrides(opts.search ?? globalThis.location?.search ?? "", timeZone, nowMs);
  const seed = o.seed ?? 1;
  const hasOverride = Object.keys(o).length > 0;
  if (o.pinnedMs !== undefined && o.speed === undefined) {
    const { pinnedMs: startMs, day } = o;
    return { startMs, timeZone, seed, day, live: false, speed: 0, persist: false };
  }
  return {
    startMs: o.pinnedMs ?? nowMs,
    timeZone,
    seed,
    live: true,
    speed: o.speed ?? 1,
    day: o.day,
    persist: !hasOverride,
  };
}

// ============================================
// LOAD / UNLOAD
// ============================================

export async function loadDemoHouse(opts: DemoHouseOptions): Promise<void> {
  const time = opts.time ?? systemClock;
  const clock = resolveClock(opts, time);
  // In place before the house is published.
  restoreSource?.();
  restoreSource = installDataSource({ ...demoSource, clock: time });
  stopDemoEnergyTicker();
  liveCalendarDay(clock.day, clock.startMs, clock.timeZone);
  const world = worldFor(clock.timeZone, clock.seed, calendarMs(clock.startMs));
  setWorld(world);
  const generated = generateHouse(HOUSE, new Date(clock.startMs).toISOString());

  const log = clock.persist ? readLog(demoStorage(), HOUSE.version, clock.startMs) : [];
  const model = replayedModel(generated, world, log, clock.startMs);
  for (const [entityId, word] of Object.entries(opts.poses ?? {})) model.pose(entityId, word);

  const publishMs = new Map<string, number>();
  for (const entityId of generated.entityIds) {
    const kind = model.deviceOf(entityId)?.kind;
    publishMs.set(entityId, kind ? (KINDS[kind].publishMs ?? 0) : 0);
  }

  const projections = model.project();
  const wallMs = time.now();
  const published: DemoSession["published"] = new Map();
  for (const [entityId, projection] of Object.entries(projections)) {
    published.set(entityId, { projection, wallMs });
  }

  const { registry } = generated;
  // One home, one change: a reader sees the whole demo home or none of it.
  const house = firstReading(generated, projections, new Date(clock.startMs).toISOString());
  mergeEntities(house, new Set(Object.keys(house)));
  mergeSlice("entityRegistry", registry.entityRegistry);
  mergeSlice("areas", registry.areas);
  mergeSlice("floors", registry.floors);
  mergeSlice("devices", registry.devices);
  setLocalState("hassUrl", DEMO_HASS_URL);
  setLocalState("connectionState", "connected");
  setLocalState("entitiesLoaded", true);

  runSession({
    generated,
    model,
    live: clock.live,
    startMs: clock.startMs,
    wallStartMs: wallMs,
    speed: clock.speed,
    published,
    publishMs,
    log: [...log],
    persist: clock.persist,
    time,
  });
  if (clock.live) startTicker(time);
}

export function unloadDemoData(): void {
  stopDemoEnergyTicker();
  runSession(null);
  restoreSource?.();
  restoreSource = null;
  setWorld(worldFor("UTC", 1, 0));
  liveCalendarDay(undefined, 0, "UTC");

  mergeEntities({}, new Set());
  mergeSlice("entityRegistry", {});
  mergeSlice("areas", {});
  mergeSlice("floors", {});
  mergeSlice("devices", {});
  setLocalState("hassUrl", null);
  setLocalState("connectionState", "disconnected");
  setLocalState("entitiesLoaded", false);
}

export async function resetDemo(): Promise<void> {
  clearLog(demoStorage(), HOUSE.version);
  unloadDemoData();
  await loadDemoHouse({ clock: "live" });
}

// ============================================
// TICKER
// ============================================

function startTicker(time: Clock): void {
  if (ticker !== null) return;
  ticker = { handle: time.setInterval(tickDemo, TICK_MS), time };
}

function stopDemoEnergyTicker(): void {
  if (ticker !== null) {
    ticker.time.clearInterval(ticker.handle);
    ticker = null;
  }
}
