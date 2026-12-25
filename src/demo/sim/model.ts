import type { Pose } from "../kinds/poses";
import { noise } from "../world/noise";
import type { World } from "../world/world";
import type {
  DeviceKind,
  DeviceSpec,
  KindName,
  Projection,
  ServiceCall,
  SimContext,
  SimEvent,
} from "../kinds/types";

export type HoldUntil = "boundary" | "event";

export interface DemoModel {
  readonly nowMs: number;
  /** Returns how many targets the model handled; unmocked targets are skipped. */
  dispatch(call: ServiceCall): number;
  /** `stepMs` overrides the model's step for this advance only. */
  advanceTo(ms: number, stepMs?: number): void;
  project(): Record<string, Projection>;
  projectDevice(key: string): Record<string, Projection>;
  deviceOf(entityId: string): DeviceSpec | undefined;
  hold(entityId: string, until: HoldUntil): void;
  isHeld(entityId: string): boolean;
  clearHolds(kind: HoldUntil): void;
  /** Queues a call; when it comes due, entities held by then are skipped. */
  schedule(atMs: number, call: ServiceCall): void;
  /** Rests a device's primary entity in a named state at once; throws on an id or word it refuses. */
  pose(entityId: string, word: string): void;
}

export interface Driver {
  settle(model: DemoModel): void;
  nextAtMs(): number;
  step(model: DemoModel, fromMs: number, toMs: number): void;
}

interface Queued {
  atMs: number;
  seq: number;
  call: ServiceCall;
}

const MAX_EFFECT_DEPTH = 4;

export function createDemoModel(
  devices: DeviceSpec[],
  kinds: Record<KindName, DeviceKind>,
  opts: {
    startMs: number;
    world: World;
    stepMs?: number;
    log?: (msg: string) => void;
    driver?: () => Driver;
    /** A device runs the ticks it missed only when a call or a projection reaches it (history replay). */
    lazyTicks?: boolean;
    poses?: Partial<Record<KindName, Pose>>;
  },
): DemoModel {
  const stepMs = opts.stepMs ?? 1000;
  const log = opts.log ?? (() => {});
  let nowMs = opts.startMs;
  const ctxAt = (atMs: number): SimContext => ({
    nowMs: atMs,
    world: opts.world,
    noise: (k) => noise(opts.world.seed, k),
  });
  const ctx = (): SimContext => ctxAt(nowMs);
  const lazy = opts.lazyTicks === true;
  const ticks: { atMs: number; dtMs: number }[] = [];
  const tickCursor = new Map<string, number>();
  const byKey = new Map(devices.map((d) => [d.key, d]));
  const byEntity = new Map<string, DeviceSpec>();
  const states = new Map<string, unknown>();
  const holds = new Map<string, HoldUntil>();
  let queue: Queued[] = [];
  let queueSeq = 0;
  const driver = opts.driver?.();

  for (const d of devices) {
    for (const seed of kinds[d.kind].entities(d)) byEntity.set(seed.entityId, d);
    if (!lazy) states.set(d.key, kinds[d.kind].apply(undefined, { type: "init" }, d, ctx()));
  }

  function stateOf(d: DeviceSpec): unknown {
    if (!lazy) return states.get(d.key);
    const kind = kinds[d.kind];
    let s = states.has(d.key)
      ? states.get(d.key)
      : kind.apply(undefined, { type: "init" }, d, ctxAt(opts.startMs));
    let i = tickCursor.get(d.key) ?? 0;
    for (; i < ticks.length; i++) {
      const t = ticks[i];
      if (t) s = kind.apply(s, { type: "tick", dtMs: t.dtMs }, d, ctxAt(t.atMs));
    }
    tickCursor.set(d.key, i);
    states.set(d.key, s);
    return s;
  }

  function applyTo(d: DeviceSpec, event: SimEvent, depth: number): void {
    const kind = kinds[d.kind];
    const before = stateOf(d);
    const next = kind.apply(before, event, d, ctx());
    states.set(d.key, next);
    if (depth >= MAX_EFFECT_DEPTH || !kind.effects) return;
    for (const call of kind.effects(next, event, d, before)) dispatchAt(call, depth + 1);
  }

  function dispatchAt(call: ServiceCall, depth: number): number {
    let handled = 0;
    for (const entityId of call.entityIds) {
      const d = byEntity.get(entityId);
      const kind = d ? kinds[d.kind] : undefined;
      if (!d || !kind || (kind.handles && !kind.handles.includes(call.service))) {
        log(`demo: unmocked ${call.domain}.${call.service} on ${entityId}`);
        continue;
      }
      applyTo(d, { type: "call", entityId, service: call.service, data: call.data }, depth);
      handled++;
    }
    return handled;
  }

  function flushDue(): void {
    if (queue.length === 0 || (queue[0]?.atMs ?? Infinity) > nowMs) return;
    const due = queue.filter((q) => q.atMs <= nowMs);
    queue = queue.filter((q) => q.atMs > nowMs);
    for (const { call } of due) {
      const entityIds = call.entityIds.filter((id) => !holds.has(id));
      if (entityIds.length > 0) dispatchAt({ ...call, entityIds }, 0);
    }
  }

  function pose(entityId: string, word: string): void {
    const d = byEntity.get(entityId);
    if (!d) throw new Error(`demo: no device has ${entityId}`);
    const primary = kinds[d.kind].entities(d).find((e) => e.primary)?.entityId;
    const kindPose = primary === entityId ? opts.poses?.[d.kind] : undefined;
    const words = kindPose?.words(d) ?? [];
    if (!kindPose || words.length === 0) throw new Error(`demo: ${entityId} takes no states`);
    if (!words.includes(word)) {
      throw new Error(`demo: ${entityId} cannot rest in "${word}"; it takes: ${words.join(", ")}`);
    }
    states.set(d.key, kindPose.rest(stateOf(d), word, d, ctx()));
  }

  const model: DemoModel = {
    get nowMs() {
      return nowMs;
    },
    dispatch: (call) => dispatchAt(call, 0),
    advanceTo(ms, step = stepMs) {
      while (nowMs < ms) {
        const nextEvent = Math.min(queue[0]?.atMs ?? Infinity, driver?.nextAtMs() ?? Infinity);
        const dtMs = Math.min(step, ms - nowMs, Math.max(1, nextEvent - nowMs));
        const prev = nowMs;
        nowMs += dtMs;
        // Physics covers (prev, now] before events landing at now, so coarse steps never age a fresh event.
        if (lazy) ticks.push({ atMs: nowMs, dtMs });
        else for (const d of devices) applyTo(d, { type: "tick", dtMs }, MAX_EFFECT_DEPTH);
        flushDue();
        driver?.step(model, prev, nowMs);
        flushDue();
      }
    },
    project() {
      const out: Record<string, Projection> = {};
      for (const d of devices) Object.assign(out, kinds[d.kind].project(stateOf(d), d, ctx()));
      return out;
    },
    projectDevice(key) {
      const d = byKey.get(key);
      return d ? kinds[d.kind].project(stateOf(d), d, ctx()) : {};
    },
    deviceOf: (entityId) => byEntity.get(entityId),
    hold: (entityId, until) => void holds.set(entityId, until),
    isHeld: (entityId) => holds.has(entityId),
    clearHolds(kind) {
      for (const [id, until] of holds) if (until === kind) holds.delete(id);
    },
    schedule(atMs, call) {
      queue.push({ atMs, seq: queueSeq++, call });
      queue.sort((a, b) => a.atMs - b.atMs || a.seq - b.seq);
    },
    pose,
  };
  driver?.settle(model);
  return model;
}
