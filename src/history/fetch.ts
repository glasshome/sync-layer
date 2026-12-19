/**
 * History Fetching
 *
 * @packageDocumentation
 */

import { dataSource } from "../core/data-source";
import { watchError } from "../core/watch-error";
import type { EntityId } from "../core/types";
import { historyStateToTimeline } from "./points";
import type {
  EntityHistoryData,
  EntityHistoryQueryOptions,
  EntityHistoryState,
  HistoryQueryOptions,
  TimelineState,
} from "./types";

/**
 * Fetch history for entities during a time period
 */
export function fetchHistory(
  options: HistoryQueryOptions,
): Promise<Record<EntityId, EntityHistoryState[]>> {
  return dataSource().history(options);
}

/**
 * Fetch history for a single entity
 */
export async function fetchEntityHistory(
  entityId: EntityId,
  options: EntityHistoryQueryOptions,
): Promise<EntityHistoryData> {
  const {
    startTime,
    endTime,
    includeStartTimeState = true,
    significantChangesOnly = true,
    minimalResponse = false,
    noAttributes,
  } = options;

  try {
    const historyData = await fetchHistory({
      startTime,
      endTime,
      entityIds: [entityId],
      includeStartTimeState,
      significantChangesOnly,
      minimalResponse,
      noAttributes,
    });

    const entityHistory = historyData[entityId] ?? [];
    // Asked without attributes, Home Assistant may leave the field out.
    for (const point of entityHistory) point.a ??= {};

    const timeline: TimelineState[] = entityHistory.map(historyStateToTimeline);

    return {
      entityId,
      timeline,
      entityHistory,
      loading: false,
      error: null,
      lastFetched: Date.now(),
    };
  } catch (error) {
    return {
      entityId,
      timeline: [],
      entityHistory: [],
      loading: false,
      error: watchError(error),
      lastFetched: null,
    };
  }
}
