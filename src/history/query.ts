import { markRaw } from "solid-js";
import { dataSource } from "../core/data-source";
import { setLocalState } from "../core/store";
import type { EntityId } from "../core/types";
import { fetchEntityHistory } from "./fetch";
import { boundedHistory, historyStateToTimeline } from "./points";
import type { EntityHistoryData, EntityHistoryQueryOptions } from "./types";

// ============================================
// TRACKING
// ============================================

interface Tracked {
  count: number;
  /** Start of the widest window held; a failed fetch holds none, so the next tracker asks again. */
  startMs: number;
  ready: Promise<EntityHistoryData>;
}

/** Live trackers per entity, with the widest window held. Ref-counted because a timeline is shared: two
 *  widgets on the same entity must not let the first unmount delete the store
 *  data the second is still rendering (appendHistoryPoint would then silently
 *  drop every update and the survivor's chart would freeze). */
const trackedEntities = new Map<EntityId, Tracked>();

/** Check if an entity has active history tracking. */
export function isHistoryTracked(entityId: EntityId): boolean {
  return trackedEntities.has(entityId);
}

/** Start tracking history for an entity. Fetches initial backfill. */
export function trackEntityHistory(
  entityId: EntityId,
  options: EntityHistoryQueryOptions,
): Promise<EntityHistoryData> {
  return dataSource().trackHistory(entityId, options);
}

/** Release one tracker. The entity's data is cleared only when the last one goes. */
export function untrackEntityHistory(entityId: EntityId): void {
  dataSource().untrackHistory(entityId);
}

/** The tracker for a source that holds history in this store: it fetches only to reach further back than the window held. */
export function trackHistoryLocally(
  entityId: EntityId,
  options: EntityHistoryQueryOptions,
): Promise<EntityHistoryData> {
  const held = trackedEntities.get(entityId);
  const startMs = options.startTime.getTime();
  if (held && startMs >= held.startMs) {
    held.count++;
    return held.ready;
  }
  const entry: Tracked = {
    count: (held?.count ?? 0) + 1,
    startMs,
    ready: loadHistory(entityId, options).then((data) => {
      if (trackedEntities.get(entityId) !== entry) return data;
      if (data.error) entry.startMs = Infinity;
      setLocalState("history", (map) => {
        map[entityId] = data;
      });
      return data;
    }),
  };
  trackedEntities.set(entityId, entry);
  return entry.ready;
}

async function loadHistory(
  entityId: EntityId,
  options: EntityHistoryQueryOptions,
): Promise<EntityHistoryData> {
  const fetched = await fetchEntityHistory(entityId, options);
  const entityHistory = boundedHistory(
    fetched.entityHistory,
    options.startTime.getTime() / 1000,
    options.endTime && options.endTime.getTime() / 1000,
  );
  return {
    ...fetched,
    entityHistory: markRaw(entityHistory),
    timeline: markRaw(
      entityHistory === fetched.entityHistory
        ? fetched.timeline
        : entityHistory.map(historyStateToTimeline),
    ),
  };
}

export function untrackHistoryLocally(entityId: EntityId): void {
  const held = trackedEntities.get(entityId);
  if (!held) return;
  if (held.count > 1) {
    held.count--;
    return;
  }
  trackedEntities.delete(entityId);

  setLocalState("history", (map) => {
    delete map[entityId];
  });
}
