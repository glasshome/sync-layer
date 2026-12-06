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

/** Live tracker count per entity. Ref-counted because a timeline is shared: two
 *  widgets on the same entity must not let the first unmount delete the store
 *  data the second is still rendering (appendHistoryPoint would then silently
 *  drop every update and the survivor's chart would freeze). */
const trackedEntities = new Map<EntityId, number>();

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

/** The tracker for a source that holds history in this store. */
export async function trackHistoryLocally(
  entityId: EntityId,
  options: EntityHistoryQueryOptions,
): Promise<EntityHistoryData> {
  trackedEntities.set(entityId, (trackedEntities.get(entityId) ?? 0) + 1);

  const fetched = await fetchEntityHistory(entityId, options);
  const entityHistory = boundedHistory(
    fetched.entityHistory,
    options.startTime.getTime() / 1000,
    options.endTime && options.endTime.getTime() / 1000,
  );
  const historyData = {
    ...fetched,
    entityHistory: markRaw(entityHistory),
    timeline: markRaw(
      entityHistory === fetched.entityHistory
        ? fetched.timeline
        : entityHistory.map(historyStateToTimeline),
    ),
  };

  setLocalState("history", (map) => {
    map[entityId] = historyData;
  });

  return historyData;
}

export function untrackHistoryLocally(entityId: EntityId): void {
  const remaining = (trackedEntities.get(entityId) ?? 0) - 1;
  if (remaining > 0) {
    trackedEntities.set(entityId, remaining);
    return;
  }
  trackedEntities.delete(entityId);

  setLocalState("history", (map) => {
    delete map[entityId];
  });
}
