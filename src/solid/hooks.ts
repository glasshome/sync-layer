/**
 * SolidJS Hooks for Sync-Layer
 *
 * Thin createMemo wrappers over the native SolidJS store.
 * Since the store IS SolidJS (Plan 01 replaced Zustand with createStore),
 * no subscription bridge is needed -- SolidJS auto-tracks fine-grained
 * reactivity through the store proxy.
 *
 * Every hook is just `createMemo(() => state.something)`.
 *
 * @packageDocumentation
 */

import { privilegedConn } from "../core/privileged-conn";
import type { HassConfig, HassUnitSystem } from "@glasshome/ha-types";
import type { Accessor } from "solid-js";
import { createDeferred, createEffect, createMemo, isPending, mapArray, refresh } from "solid-js";
import type {
  AreaView,
  CameraStreamData,
  ConnectionState,
  EntityHistoryData,
  EntityView,
  HassEntity,
  StatisticsQueryOptions,
  StatisticValue,
  ForecastType,
  WeatherForecastsData,
} from "@glasshome/sync-layer";
import type { GlassHomeState } from "../core/store";
// Relative, not the package's own entry. Importing values from
// "@glasshome/sync-layer" here loads a SECOND copy of this package — the store
// included — so reads and writes hit different singletons. It only ever looked
// fine because everything went through that second copy consistently; the store
// has a runtime detector for exactly this (`__GH_SYNC_LAYER_STORE__`) and it
// fires the moment one module reaches the store relatively. Same class as
// finding 45, inside the package this time. Reach your own modules by path.
import { areaViewEquals, buildAreaView, getAreaViews } from "../entities/area-views";
import { entityViewEquals, getEntityView } from "../entities/views";
import { refreshStream } from "../camera/query";
import { callService, toggle, turnOff, turnOn } from "../commands/service";
import { registerEntity } from "../connection/subscription-manager";
import { trackCalendarEvents } from "../calendar/track";
import { trackForecast } from "../weather/track";
import type { CalendarEventsData, CalendarWindowOptions } from "../calendar/types";
import { isDemoMode } from "../demo/demo-provider";
import { fetchStatisticsDuringPeriod } from "../history/statistics";
import { state } from "../core/store";

function registerAll(ids: readonly string[]): () => void {
  const unregisters = ids.map((id) => registerEntity(id));
  return () => {
    for (const unregister of unregisters) unregister();
  };
}

/** Long-term statistics: the value accessor, which throws the last error, with its fetch state. */
export interface StatisticsResource {
  (): StatisticValue[] | undefined;
  readonly loading: boolean;
  readonly error: unknown;
  readonly latest: StatisticValue[] | undefined;
  readonly state: "pending" | "ready" | "refreshing" | "errored";
  /** Asks again for the same window, keeping the shown buckets and `loading` unchanged until the answer lands. */
  refresh(): void;
}

// ============================================
// ENTITY HOOKS
// ============================================

/**
 * Get a reactive EntityView for an entity ID.
 *
 * Registers the entity for live updates via the subscription manager.
 * Only re-runs when the specific entity's data changes.
 */
export function useEntity(entityId: Accessor<string> | string): Accessor<EntityView | undefined> {
  const getId = typeof entityId === "function" ? entityId : () => entityId;

  createEffect(
    () => getId(),
    (id) => {
      if (id) return registerEntity(id);
    },
  );

  return createMemo(
    () => {
      const id = getId();
      if (!id) return undefined;
      return getEntityView(id);
    },
    { equals: entityViewEquals },
  );
}

/**
 * Get reactive EntityViews for multiple entity IDs.
 *
 * Registers all entity IDs for live updates via the subscription manager.
 */
export function useEntities(entityIds: Accessor<string[]>): Accessor<EntityView[]> {
  createEffect(() => entityIds(), registerAll);

  // A view per id, so one entity changing rebuilds its view and none of the others.
  const views = mapArray(entityIds, (id) =>
    createMemo(() => getEntityView(id), { equals: entityViewEquals }),
  );
  return createMemo(() => views().flatMap((view) => view() ?? []), {
    equals: (a, b) => a.length === b.length && a.every((view, i) => view === b[i]),
  });
}

/**
 * Get raw HassEntity state (without EntityView transformation).
 *
 * Registers the entity for live updates via the subscription manager.
 */
export function useEntityState(
  entityId: Accessor<string> | string,
): Accessor<HassEntity | undefined> {
  const getId = typeof entityId === "function" ? entityId : () => entityId;

  createEffect(
    () => getId(),
    (id) => {
      if (id) return registerEntity(id);
    },
  );

  return createMemo(() => state.entities[getId()]);
}

// ============================================
// CONNECTION HOOKS
// ============================================

/**
 * Get reactive connection status.
 */
export function useConnection(): {
  status: Accessor<ConnectionState>;
  isConnected: Accessor<boolean>;
} {
  const status: Accessor<ConnectionState> = createMemo(() => state.connectionState);
  const isConnected: Accessor<boolean> = createMemo(() => state.connectionState === "connected");
  return { status, isConnected };
}

// ============================================
// CONFIG / LOCALIZATION HOOKS
// ============================================

/** Reactive Home Assistant core config (null until loaded). */
export function useHassConfig(): Accessor<HassConfig | null> {
  return createMemo(() => state.config);
}

/** Reactive HA unit system (length/mass/temperature/volume), or null until loaded. */
export function useUnitSystem(): Accessor<HassUnitSystem | null> {
  return createMemo(() => state.config?.unit_system ?? null);
}

/** Reactive temperature unit from HA config, including the degree sign. Defaults to "°C". */
export function useTemperatureUnit(): Accessor<string> {
  return createMemo(() => state.config?.unit_system.temperature ?? "°C");
}

/** Reactive UI locale (BCP 47 tag) from HA config. Defaults to "en". */
export function useLocale(): Accessor<string> {
  return createMemo(() => state.config?.language || "en");
}

/** Reactive currency (ISO 4217) from HA config. Defaults to "USD". */
export function useCurrency(): Accessor<string> {
  return createMemo(() => state.config?.currency || "USD");
}

// ============================================
// SERVICE HOOKS
// ============================================

/**
 * Get all service call functions.
 */
export function useService(): {
  callService: typeof callService;
  turnOn: typeof turnOn;
  turnOff: typeof turnOff;
  toggle: typeof toggle;
} {
  return { callService, turnOn, turnOff, toggle };
}

/** Get turnOn command function */
export function useTurnOn(): typeof turnOn {
  return turnOn;
}

/** Get turnOff command function */
export function useTurnOff(): typeof turnOff {
  return turnOff;
}

/** Get toggle command function */
export function useToggle(): typeof toggle {
  return toggle;
}

// ============================================
// AREA HOOKS
// ============================================

/**
 * Get reactive list of all area views.
 */
export function useAreas(): Accessor<AreaView[]> {
  return createMemo(
    // Registry-driven: getAreaViews resolves membership without reading entity
    // state (AreaView.entities is a lazy getter), so this memo recomputes on
    // registry changes, not on every entity state tick.
    () => getAreaViews(),
    {
      equals: (a, b) => {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
          const aItem = a[i];
          const bItem = b[i];
          if (!aItem || !bItem) return false;
          // Compare entityIds.length, not entities.length: the latter would
          // invoke the lazy getter and pull entity state back into this memo.
          if (
            aItem.id !== bItem.id ||
            aItem.modifiedAt !== bItem.modifiedAt ||
            aItem.entityIds.length !== bItem.entityIds.length
          )
            return false;
        }
        return true;
      },
    },
  );
}

/**
 * Get a reactive AreaView for a specific area.
 *
 * Registers all entities in the area for live updates.
 */
export function useArea(areaId: Accessor<string> | string): Accessor<AreaView | undefined> {
  const getId = typeof areaId === "function" ? areaId : () => areaId;

  const view = createMemo(
    () => {
      const id = getId();
      if (!id || !state.areas[id]) return undefined;
      try {
        return buildAreaView(id);
      } catch {
        return undefined;
      }
    },
    { equals: areaViewEquals },
  );

  // Register resolved entity IDs from the area
  createEffect(() => view()?.entityIds ?? [], registerAll);

  return view;
}

// ============================================
// EXTENDED DATA HOOKS
// ============================================

/**
 * Get reactive entity history data.
 *
 * History data is populated into the store via subscriptions;
 * this hook reads it reactively and hands out plain arrays.
 */
export function useEntityHistory(
  entityId: Accessor<string> | string,
): Accessor<EntityHistoryData | undefined> {
  const getId = typeof entityId === "function" ? entityId : () => entityId;
  return createMemo(() => {
    const held = state.history[getId()];
    return (
      held && {
        entityId: held.entityId,
        timeline: held.timeline,
        entityHistory: held.entityHistory,
        loading: held.loading,
        error: held.error,
        lastFetched: held.lastFetched,
      }
    );
  });
}

/**
 * Connection stub for demo mode: the statistics fetcher's demo branch never
 * sends a message, so this only satisfies the signature.
 */
const DEMO_STATS_CONNECTION = {
  sendMessagePromise<T>(): Promise<T> {
    return Promise.reject(new Error("demo mode: no connection"));
  },
};

/**
 * Get reactive long-term statistics for a statistic id.
 *
 * Fetches via `recorder/statistics_during_period` and re-fetches whenever the
 * statistic id or options change, keeping the last buckets until the answer
 * lands. The returned Resource exposes `.loading` and `.error` alongside the
 * value accessor.
 */
export function useEntityStatistics(
  statisticId: Accessor<string> | string,
  options: Accessor<StatisticsQueryOptions> | StatisticsQueryOptions,
): StatisticsResource {
  const getId = typeof statisticId === "function" ? statisticId : () => statisticId;
  const getOptions = typeof options === "function" ? options : () => options;

  const answer = createDeferred<StatisticsAnswer | undefined>(
    (prev) =>
      loadStatistics(getId(), getOptions()).then(
        (values) => ({ values }),
        (cause: unknown) => ({ values: prev?.values, failed: { cause } }),
      ),
    { loadingValue: undefined },
  );
  const loading = () => answer() === undefined || isPending(answer);

  const read = () => {
    const failed = answer()?.failed;
    if (failed) throw failed.cause;
    return answer()?.values;
  };
  return Object.defineProperties(read, {
    loading: { get: loading },
    error: { get: () => answer()?.failed?.cause },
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

interface StatisticsAnswer {
  values: StatisticValue[] | undefined;
  failed?: { cause: unknown };
}

async function loadStatistics(
  id: string,
  options: StatisticsQueryOptions,
): Promise<StatisticValue[]> {
  if (!id) return [];
  const conn = privilegedConn();
  // Demo mode has no real connection; the statistics fetcher synthesizes
  // data from the energy model and ignores the connection argument.
  if (!conn && !isDemoMode()) return [];
  const result = await fetchStatisticsDuringPeriod(conn ?? DEMO_STATS_CONNECTION, [id], options);
  return result[id] ?? [];
}

/**
 * Get reactive camera stream data.
 */
export function useCamera(entityId: Accessor<string> | string): {
  stream: Accessor<CameraStreamData | null>;
  refresh: () => void;
} {
  const getId = typeof entityId === "function" ? entityId : () => entityId;
  return {
    stream: createMemo(() => state.streams[getId()] ?? null),
    refresh: () => {
      const id = getId();
      if (id) void refreshStream(id);
    },
  };
}

/**
 * Live calendar events for one calendar entity.
 *
 * Tracks the entity on mount (opening or joining the shared
 * `calendar/event/subscribe`) and untracks on cleanup; HA pushes the initial
 * snapshot and every later change, so the accessor is reactive with no
 * polling. `undefined` until the subscription is established.
 */
export function useCalendarEvents(
  entityId: Accessor<string> | string,
  options?: CalendarWindowOptions,
): Accessor<CalendarEventsData | undefined> {
  const getId = typeof entityId === "function" ? entityId : () => entityId;
  createEffect(
    () => getId(),
    (id) => {
      if (id) return trackCalendarEvents(id, options);
    },
  );
  return createMemo(() => state.calendars[getId()]);
}

/**
 * Get reactive weather forecast data. With `types`, the forecast stays live
 * while the caller is mounted: Home Assistant pushes each new one, no polling.
 */
export function useForecast(
  entityId: Accessor<string> | string,
  types?: ForecastType[],
): Accessor<WeatherForecastsData | undefined> {
  const getId = typeof entityId === "function" ? entityId : () => entityId;
  createEffect(
    () => getId(),
    (id) => {
      if (!id || !types) return;
      const untrackAll = types.map((type) => trackForecast(id, type));
      return () => {
        for (const untrack of untrackAll) untrack();
      };
    },
  );
  return createMemo(() => state.forecasts[getId()]);
}

// ============================================
// GENERIC STORE ACCESS
// ============================================

/**
 * Escape hatch for direct store access with a selector.
 *
 * Use when no specific hook exists for your data need.
 */
export function useStore<T>(selector: (s: GlassHomeState) => T): Accessor<T> {
  return createMemo(() => selector(state));
}
