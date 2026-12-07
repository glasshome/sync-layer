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

import type { HassUnitSystem } from "@glasshome/ha-types";
import type { Accessor } from "solid-js";
import { createEffect, createMemo, mapArray, untrack } from "solid-js";
import type { CameraStreamData } from "../camera/types";
import type { Kind } from "@glasshome/widget-contract";
import type {
  AreaView,
  ConnectionState,
  EntityList,
  EntityRef,
  EntityView,
  HassEntity,
  WatchError,
} from "../core/types";
import type { StatisticsQueryOptions, StatisticValue } from "../history/statistics";
import { entityIdOf } from "./entity-target";
import { byDomain } from "./indices";
import { useHistory } from "./history-hook";
import type { ForecastType, WeatherForecastsData } from "../weather/types";
import type { GlassHomeState } from "../core/store";
// Relative, not the package's own entry. Importing values from
// "@glasshome/sync-layer" here loads a SECOND copy of this package — the store
// included — so reads and writes hit different singletons. It only ever looked
// fine because everything went through that second copy consistently; the store
// has a runtime detector for exactly this (`__GH_SYNC_LAYER_STORE__`) and it
// fires the moment one module reaches the store relatively. Same class as
// finding 45, inside the package this time. Reach your own modules by path.
import { areaEntityIds, areaViewEquals, buildAreaView, getAreaViews } from "../entities/area-views";
import { entityViewEquals, getEntityView } from "../entities/views";
import { refreshStream } from "../camera/query";
import { callService, toggle, turnOff, turnOn } from "../commands/service";
import { registerEntity } from "../connection/subscription-manager";
import { dataSource } from "../core/data-source";
import { deepEqual } from "../core/equal";
import { pickWidgetConfig, type WidgetHassConfig } from "../core/widget-config";
import type { CalendarEventsData, CalendarWindowOptions } from "../calendar/types";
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
  readonly error: WatchError | null;
  readonly latest: StatisticValue[] | undefined;
  readonly state: "pending" | "ready" | "refreshing" | "errored";
  /** Asks again for the same window, keeping the shown buckets and `loading` unchanged until the answer lands. */
  refresh(): void;
}

// ============================================
// ENTITY HOOKS
// ============================================

/**
 * A reactive view of one entity, registered for live updates while mounted.
 * Only re-runs when that entity's view changes.
 */
export function useEntity<K extends Kind>(
  ref: Accessor<string | EntityRef<K> | undefined>,
): Accessor<EntityView<K> | undefined> {
  const id = createMemo(() => entityIdOf(ref()));

  createEffect(id, (held) => {
    if (held) return registerEntity(held);
  });

  return createMemo(() => (id() ? viewOf<K>(id()) : undefined), { equals: entityViewEquals });
}

/** Which entities a query names: a kind (aliases included), an area, both (the overlap), or neither (every entity held). */
export type EntityQuery<K extends Kind = Kind> = { kind?: K; area?: string };

export type EntityTarget<K extends Kind> = EntityList<K> | readonly string[] | EntityQuery<K>;

/** A query reads only ids the store holds, so a realm never registers an entity it was not granted. */
function queryIds(query: EntityQuery): string[] {
  const held = query.kind ? (byDomain()[query.kind] ?? []) : Object.keys(state.entities);
  const inArea = query.area ? new Set(areaEntityIds(query.area)) : undefined;
  const ids = inArea ? held.filter((id) => inArea.has(id) && id in state.entities) : [...held];
  return ids.sort();
}

function idsOf(target: EntityTarget<Kind> | undefined): string[] {
  if (!target) return [];
  return Array.isArray(target) ? [...target] : queryIds(target as EntityQuery);
}

/**
 * Reactive views of several entities, each registered for live updates while mounted.
 * The target is ids (kept in the order given) or a query (sorted by id).
 */
export function useEntities<K extends Kind = Kind>(
  target: EntityTarget<K> | Accessor<EntityTarget<K> | undefined>,
): Accessor<readonly EntityView<K>[]> {
  const list = createMemo(() => idsOf(typeof target === "function" ? target() : target), {
    equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  });
  createEffect(list, registerAll);

  // A view per id, so one entity changing rebuilds its view and none of the others.
  const views = mapArray(list, (id) =>
    createMemo(() => viewOf<K>(id), { equals: entityViewEquals }),
  );
  return createMemo(() => views().flatMap((view) => view() ?? []), {
    equals: (a, b) => a.length === b.length && a.every((view, i) => view === b[i]),
  });
}

/** A ref of kind K names an entity of kind K, so its view is read as one. */
const viewOf = <K extends Kind>(id: string) => getEntityView(id) as EntityView<K> | undefined;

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
  /** True once the home's first full load has finished, and through a dropped link after it. */
  isLoaded: Accessor<boolean>;
} {
  const status: Accessor<ConnectionState> = createMemo(() => state.connectionState);
  const isConnected: Accessor<boolean> = createMemo(() => state.connectionState === "connected");
  const isLoaded: Accessor<boolean> = createMemo(() => state.entitiesLoaded);
  return { status, isConnected, isLoaded };
}

// ============================================
// CONFIG / LOCALIZATION HOOKS
// ============================================

/** The six config keys a widget receives, or null until loaded. */
export function useHassConfig(): Accessor<WidgetHassConfig | null> {
  return createMemo(() => (state.config ? pickWidgetConfig(state.config) : null), {
    equals: deepEqual,
  });
}

/** Reactive HA unit system (length/mass/temperature/volume), or null until loaded. */
export function useUnitSystem(): Accessor<HassUnitSystem | null> {
  return createMemo(() => state.config?.unit_system ?? null);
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
  const modifiedAt = new WeakMap<AreaView, string | undefined>();
  return createMemo(
    // Registry-driven: getAreaViews resolves membership without reading entity
    // state (AreaView.entities is a lazy getter), so this memo recomputes on
    // registry changes, not on every entity state tick.
    () => {
      const views = getAreaViews();
      for (const view of views) {
        modifiedAt.set(
          view,
          untrack(() => state.areas[view.id]?.modified_at),
        );
      }
      return views;
    },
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
            modifiedAt.get(aItem) !== modifiedAt.get(bItem) ||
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

/** The change list of one entity, tracked while mounted; the same call as `useHistory`. */
export const useEntityHistory = useHistory;

/** Long-term statistics of one id: `useHistory` with `every` for the period. */
export function useEntityStatistics(
  statisticId: Accessor<string> | string,
  options: Accessor<StatisticsQueryOptions> | StatisticsQueryOptions,
): StatisticsResource {
  const asked = () => (typeof options === "function" ? options() : options);
  return useHistory(typeof statisticId === "function" ? statisticId : () => statisticId, () => {
    const { period, ...window } = asked();
    return { ...window, every: period };
  });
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
  target: Accessor<string | EntityRef<"calendar"> | undefined>,
  options?: CalendarWindowOptions,
): Accessor<CalendarEventsData | undefined> {
  const id = createMemo(() => entityIdOf(target()));
  createEffect(id, (held) => {
    if (held) return dataSource().trackCalendar(held, options);
  });
  return createMemo(() => state.calendars[id()]);
}

/** Weather forecasts of the named types, live while the caller is mounted: Home Assistant pushes each new one, no polling. */
export function useForecast(
  target: Accessor<string | EntityRef<"weather"> | undefined>,
  types: readonly ForecastType[],
): Accessor<WeatherForecastsData | undefined> {
  const id = createMemo(() => entityIdOf(target()));
  createEffect(id, (held) => {
    if (!held) return;
    const untrackAll = types.map((type) => dataSource().trackForecast(held, type));
    return () => {
      for (const untrack of untrackAll) untrack();
    };
  });
  return createMemo(() => state.forecasts[id()]);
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
