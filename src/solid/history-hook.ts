import { ENTITY_ID_PATTERN, type Kind } from "@glasshome/widget-contract";
import type { Accessor } from "solid-js";
import {
  createDeferred,
  createEffect,
  createMemo,
  createSignal,
  isPending,
  refresh,
  untrack,
} from "solid-js";
import { dataSource } from "../core/data-source";
import { state } from "../core/store";
import type { EntityRef, WatchError } from "../core/types";
import { watchError } from "../core/watch-error";
import {
  fetchStatisticsDuringPeriod,
  type StatisticsPeriod,
  type StatisticsQueryOptions,
  type StatisticValue,
} from "../history/statistics";
import type { TimelineState } from "../history/types";
import { homeAssistantAdapter } from "../home-assistant";
import { entityIdOf } from "./entity-target";
import type { StatisticsResource } from "./hooks";

const DAY_MS = 24 * 60 * 60_000;

export type HistoryEvery = StatisticsPeriod;
export type HistoryWindow = { startTime?: Date; endTime?: Date };
export type TimelinePoint = Omit<TimelineState, "attributes" | "state"> & { state: string | null };
export type HistoryView = {
  window: { startTime: Date; endTime: Date | null };
  timeline: readonly TimelinePoint[];
  loading: boolean;
  error: WatchError | null;
};

type Target = Accessor<string | EntityRef<Kind> | undefined>;
type Options<W> = W | Accessor<W>;

/** The change list of one entity over a window, tracked while mounted; with `every`, its statistics buckets, in the unit the entity shows. */
export function useHistory(
  target: Target,
  options?: Options<HistoryWindow & { every?: undefined }>,
): Accessor<HistoryView | undefined>;
export function useHistory(
  target: Target,
  options: Options<HistoryWindow & { every: HistoryEvery }>,
): StatisticsResource;
export function useHistory(
  target: Target,
  options?: Options<HistoryWindow & { every?: HistoryEvery }>,
): Accessor<HistoryView | undefined> | StatisticsResource {
  const read = () => (typeof options === "function" ? options() : options) ?? {};
  const mountedAt = dataSource().clock.now();
  const startMs = createMemo(() => (read().startTime ?? new Date(mountedAt - DAY_MS)).getTime());
  const endMs = createMemo(() => read().endTime?.getTime());
  const id = createMemo(() => entityIdOf(target()));
  const every = untrack(() => read().every);
  return every === undefined
    ? changeList(id, startMs, endMs)
    : statistics(id, () => ({
        startTime: read().startTime ?? new Date(mountedAt - DAY_MS),
        endTime: read().endTime,
        period: read().every ?? every,
      }));
}

function changeList(
  id: Accessor<string>,
  startMs: Accessor<number>,
  endMs: Accessor<number | undefined>,
): Accessor<HistoryView | undefined> {
  const [refusal, setRefusal] = createSignal<{ id: string; error: WatchError }>();
  const holds = new Map<string, { accepted: number; closed: boolean }>();

  createEffect(
    () => ({ id: id(), startMs: startMs(), endMs: endMs() }),
    (at) => {
      if (!at.id) return;
      let hold = holds.get(at.id);
      if (!hold) holds.set(at.id, (hold = { accepted: 0, closed: false }));
      const mine = hold;
      const end = at.endMs === undefined ? undefined : new Date(at.endMs);
      dataSource()
        .trackHistory(at.id, { startTime: new Date(at.startMs), endTime: end })
        .then(
          () => {
            if (mine.closed) dataSource().untrackHistory(at.id);
            else {
              mine.accepted++;
              if (refusal()?.id === at.id) setRefusal(undefined);
            }
          },
          (cause: unknown) => setRefusal({ id: at.id, error: watchError(cause) }),
        );
    },
  );
  createEffect(id, (held) => {
    if (!held) return;
    return () => {
      const hold = holds.get(held);
      if (!hold) return;
      hold.closed = true;
      holds.delete(held);
      for (let n = hold.accepted; n > 0; n--) dataSource().untrackHistory(held);
    };
  });

  return createMemo(() => {
    const current = id();
    if (!current) return undefined;
    const held = state.history[current];
    const from = startMs() / 1000;
    const to = endMs() === undefined ? Infinity : (endMs() ?? 0) / 1000;
    const refused = refusal();
    const error = held?.error ?? (refused?.id === current ? refused.error : null);
    return {
      window: {
        startTime: new Date(startMs()),
        endTime: endMs() === undefined ? null : new Date(endMs() ?? 0),
      },
      timeline: (held?.timeline ?? [])
        .filter((p) => p.timestamp >= from && p.timestamp <= to)
        .map(readPoint),
      loading: held ? held.loading : error === null,
      error,
    };
  });
}

/** A point with no reading reads `null`; every other point stays the held one. */
function readPoint(point: TimelineState): TimelinePoint {
  const { state } = homeAssistantAdapter.readState(point.state);
  return state === point.state ? point : Object.freeze({ ...point, state });
}

interface StatisticsAnswer {
  values: StatisticValue[] | undefined;
  failed?: { cause: unknown };
}

function statistics(
  id: Accessor<string>,
  query: Accessor<StatisticsQueryOptions>,
): StatisticsResource {
  const answer = createDeferred<StatisticsAnswer | undefined>(
    (prev) =>
      loadStatistics(id(), query()).then(
        (values) => ({ values }),
        (cause: unknown) => ({ values: prev?.values, failed: { cause } }),
      ),
    { loadingValue: undefined },
  );
  const loading = () => answer() === undefined || isPending(answer);

  const value = () => {
    const failed = answer()?.failed;
    if (failed) throw failed.cause;
    return answer()?.values;
  };
  return Object.defineProperties(value, {
    loading: { get: loading },
    error: {
      get: () => {
        const failed = answer()?.failed;
        return failed ? watchError(failed.cause) : null;
      },
    },
    latest: { get: () => answer()?.values },
    state: {
      get: () => {
        if (loading()) return answer()?.values === undefined ? "pending" : "refreshing";
        return answer()?.failed ? "errored" : "ready";
      },
    },
    refresh: { value: () => void refresh(answer) },
  }) as StatisticsResource;
}

async function loadStatistics(
  id: string,
  options: StatisticsQueryOptions,
): Promise<StatisticValue[]> {
  if (!id) return [];
  if (!ENTITY_ID_PATTERN.test(id)) throw { kind: "refused" };
  const result = await fetchStatisticsDuringPeriod([id], options);
  return result[id] ?? [];
}
