import { $RAW, produce, unwrap } from "solid-js/store";
import { setLocalState, state } from "../core/store";
import type { EntityId, HassEntity } from "../core/types";
import { entityIdHistoryNeedsAttributes } from "./constants";
import type { EntityHistoryState, TimelineState } from "./types";

// ============================================
// TYPES
// ============================================

export interface HistoryPoint {
  entityId: EntityId;
  stateValue: string;
  attributes: Record<string, unknown>;
  lastUpdated: number;
  lastChanged?: number;
}

/** Convert compressed history state to timeline state. */
export function historyStateToTimeline(s: EntityHistoryState): TimelineState {
  return {
    timestamp: s.lu,
    state: s.s,
    attributes: s.a,
    lastChanged: s.lc,
    lastUpdated: s.lu,
  };
}

/** Hard cap on retained points per entity timeline. */
export const MAX_HISTORY_POINTS = 5760;

/**
 * `points` as at most the cap: the last point of each equal span of the window, so every kept point is
 * one Home Assistant sent and the newest is always kept. Times are in seconds.
 */
export function boundedHistory(
  points: EntityHistoryState[],
  start: number,
  end: number | undefined,
): EntityHistoryState[] {
  const last = points.at(-1);
  if (!last || points.length <= MAX_HISTORY_POINTS) return points;
  const span = Math.max(Math.max(end ?? last.lu, last.lu) - start, 1) / MAX_HISTORY_POINTS;
  const bucket = (point: EntityHistoryState) =>
    Math.min(MAX_HISTORY_POINTS - 1, Math.max(0, Math.floor((point.lu - start) / span)));
  const kept = points.filter((point, i) => {
    const next = points[i + 1];
    return !next || bucket(next) !== bucket(point);
  });
  return kept.slice(-MAX_HISTORY_POINTS);
}

// Marks an array that holds no store proxy, which spares the store's walk of every point when it is set.
function plain<T extends object>(value: T): T {
  Object.defineProperty(value, $RAW, { value, configurable: true });
  return value;
}

/**
 * Append a state change to an entity's history.
 * Called by the entity subscription handler when a tracked entity changes.
 */
export function appendHistoryPoint(
  entityId: EntityId,
  stateValue: string,
  attributes: Record<string, unknown>,
  lastUpdated: number,
  lastChanged?: number,
): void {
  bulkAppendHistoryPoints([{ entityId, stateValue, attributes, lastUpdated, lastChanged }]);
}

/**
 * Append multiple history points in one store write.
 * Called by the rAF-batched subscription flush.
 */
export function bulkAppendHistoryPoints(points: HistoryPoint[]): void {
  const added = new Map<EntityId, EntityHistoryState[]>();
  const held = unwrap(state.history);
  for (const { entityId, stateValue, attributes, lastUpdated, lastChanged } of points) {
    if (!held[entityId]) continue;
    const point = { s: stateValue, a: attributes, lu: lastUpdated, lc: lastChanged };
    const list = added.get(entityId);
    if (list) list.push(point);
    else added.set(entityId, [point]);
  }
  if (added.size === 0) return;
  // New arrays, never a push or splice: those walk every point of a history at the cap through the store.
  const landed = <T>(list: T[], more: T[]) => plain([...list, ...more].slice(-MAX_HISTORY_POINTS));
  setLocalState(
    "history",
    produce((map) => {
      for (const [entityId, more] of added) {
        const history = map[entityId];
        const plain = held[entityId];
        if (!history || !plain) continue;
        history.entityHistory = landed(plain.entityHistory, more);
        history.timeline = landed(plain.timeline, more.map(historyStateToTimeline));
      }
    }),
  );
}

/** A point per tracked entity whose state or last_changed moved, stamped with Home Assistant's own times. */
export function appendMovedHistory(moved: HassEntity[]): void {
  const points: HistoryPoint[] = [];
  for (const entity of moved) {
    if (!unwrap(state.history)[entity.entity_id]) continue;
    const lastUpdated = Date.parse(entity.last_updated) / 1000;
    const lastChanged = Date.parse(entity.last_changed) / 1000;
    if (Number.isNaN(lastUpdated)) continue;
    points.push({
      entityId: entity.entity_id,
      stateValue: entity.state,
      // Stored values never change in place, so the point holds the row's own attributes.
      attributes: entityIdHistoryNeedsAttributes(entity.entity_id) ? entity.attributes : {},
      lastUpdated,
      ...(Number.isNaN(lastChanged) ? {} : { lastChanged }),
    });
  }
  bulkAppendHistoryPoints(points);
}
