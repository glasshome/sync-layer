/** Central reactive state store for sync-layer using SolidJS createStore. */

import { createStore, reconcile, type Store, type StoreSetter } from "solid-js";

import type { CalendarEventsData } from "../calendar/types";
import type { CameraStreamData } from "../camera/types";
import type { EntityHistoryData } from "../history/types";
import type { WeatherForecastsData } from "../weather/types";
import type {
  AreaId,
  AreaRegistryEntry,
  ConnectionState,
  DeviceId,
  DeviceRegistryEntry,
  EntityId,
  FloorId,
  FloorRegistryEntry,
  HassEntity,
  LabelId,
  LabelRegistryEntry,
  StatisticData,
  StatisticMetadata,
} from "./types";

// ============================================
// STATE INTERFACE
// ============================================

/**
 * Complete state shape for the sync-layer store
 *
 * All updates go through the store's draft setter, or reconcile() for bulk replacements.
 *
 * NOTE: No EntityIndices field -- indices are derived reactively in Plan 03.
 * NOTE: No _activeSubscriptions -- managed externally.
 */
/**
 * The structural surface every conn consumer actually uses. Satisfied by a
 * real home-assistant-js-websocket Connection, the bridge facade (traffic
 * tunneled through the HA worker), and mock connections.
 */
export interface HaLink {
  sendMessagePromise<T>(message: unknown): Promise<T>;
  subscribeMessage<T>(
    callback: (message: T) => void,
    message: unknown,
  ): Promise<() => Promise<void>>;
  subscribeEvents(
    callback: (event: unknown) => void,
    eventType?: string,
  ): Promise<() => void | Promise<void>>;
}

/** Why an entity's registry row is unknown: "unlisted" until the next list, "undecoded" while its row fails, "removed" while its state outlives its row. */
export type RegistryPending = "unlisted" | "undecoded" | "removed";

export interface GlassHomeState {
  // ========== Connection ==========
  // The live HA link is deliberately NOT here. `state` is exported from this
  // package's entry, which the host serves to every widget bundle through its
  // import map, so anything on this object is widget-readable. The link tunnels
  // arbitrary HA traffic, so parking it here let any widget call any service on
  // any entity regardless of its declared capabilities (finding 46). It lives
  // in `./privileged-conn`, which is not exported.
  /** Current connection state */
  connectionState: ConnectionState;
  /** True once the first full load of the home has finished; it stays true across a dropped link and resets on a fresh load. */
  entitiesLoaded: boolean;
  /** Connection error (if any) */
  connectionError: Error | null;
  /** Home Assistant base URL */
  hassUrl: string | null;
  /** Same-origin prefix for the HA media proxy (e.g. "/ha-proxy/media"), or null
   *  to resolve media directly against hassUrl. Set by the host at connect. */
  mediaProxyBase: string | null;
  /** Home Assistant core config (unit system, locale, currency); null until loaded */
  config: import("@glasshome/ha-types").HassConfig | null;

  // ========== Runtime Entities ==========
  /** Live entity state (keyed by entity_id) */
  entities: Record<EntityId, HassEntity>;

  // ========== Registry Data ==========
  /** Entity registry entries (keyed by entity_id) */
  entityRegistry: Record<EntityId, import("@glasshome/ha-types").EntityRegistryEntry>;
  /** Entities with no registry row whose kind no registry list settles: first seen after the last list, listed in a row that did not decode, or held after their row left. */
  registryPending: Record<EntityId, RegistryPending>;
  /** Device registry entries (keyed by device ID) */
  devices: Record<DeviceId, DeviceRegistryEntry>;
  /** Area registry entries (keyed by area ID) */
  areas: Record<AreaId, AreaRegistryEntry>;
  /** Floor registry entries (keyed by floor ID) */
  floors: Record<FloorId, FloorRegistryEntry>;
  /** Label registry entries (keyed by label ID) */
  labels: Record<LabelId, LabelRegistryEntry>;

  // ========== Statistics ==========
  /** Statistics data (keyed by statistic_id) */
  statistics: Record<string, StatisticData[]>;
  /** Statistics metadata (keyed by statistic_id) */
  statisticsMetadata: Record<string, StatisticMetadata>;

  // ========== History ==========
  /** Entity history data (keyed by entity ID) */
  history: Record<EntityId, EntityHistoryData>;

  // ========== Weather Forecasts ==========
  /** Weather forecasts data (keyed by entity ID) */
  forecasts: Record<EntityId, WeatherForecastsData>;

  // ========== Calendars ==========
  /** Live calendar events (keyed by entity ID), maintained by calendar/track */
  calendars: Record<EntityId, CalendarEventsData>;

  // ========== Camera Streams ==========
  /** Camera stream data (keyed by entity ID) */
  streams: Record<EntityId, CameraStreamData>;
}

// ============================================
// INITIAL STATE
// ============================================

// A fresh object per call: the store writes into the object it was created from.
const emptyState = (): GlassHomeState => ({
  // Connection
  connectionState: "disconnected",
  entitiesLoaded: false,
  connectionError: null,
  hassUrl: null,
  mediaProxyBase: null,
  config: null,

  // Entities
  entities: {},

  // Registry
  entityRegistry: {},
  registryPending: {},
  devices: {},
  areas: {},
  floors: {},
  labels: {},

  // Statistics
  statistics: {},
  statisticsMetadata: {},

  // History
  history: {},

  // Weather Forecasts
  forecasts: {},

  // Calendars
  calendars: {},

  // Camera Streams
  streams: {},
});

// ============================================
// STORE SINGLETON
// ============================================

/**
 * Module-level SolidJS createStore singleton. `state` is the read-only proxy. Package code writes
 * Home Assistant's slices through `core/merge.ts` and its own state through `setLocalState`;
 * `setState` stays exported for tests and the realm guest, which seed a store directly.
 */
declare global {
  // eslint-disable-next-line no-var
  var __GH_SYNC_LAYER_STORE__: boolean | undefined;
}
if (globalThis.__GH_SYNC_LAYER_STORE__) {
  console.error(
    "[@glasshome/sync-layer] DUPLICATE store module instantiated. " +
      "This means @glasshome/sync-layer was bundled into >1 chunk. " +
      "Reads and writes will hit different singletons. " +
      "Check vendor build externals and relative-vs-bare imports across entry points.",
  );
}
globalThis.__GH_SYNC_LAYER_STORE__ = true;

const storeTuple = createStore<GlassHomeState>(emptyState());
export const state: Store<GlassHomeState> = storeTuple[0];
export const setState: StoreSetter<GlassHomeState> = storeTuple[1];

/** What Home Assistant sends; only `core/merge.ts` writes these, by key and value. */
type HaSlice =
  | "entities"
  | "entityRegistry"
  | "registryPending"
  | "devices"
  | "areas"
  | "floors"
  | "labels"
  | "config"
  | "calendars"
  | "forecasts";

type LocalState = Omit<GlassHomeState, HaSlice>;

/** Writes one key this package keeps itself; the root and Home Assistant's slices are out of reach. */
export function setLocalState<K extends keyof LocalState>(
  key: K,
  next: LocalState[K] | ((draft: LocalState[K]) => void),
): void {
  setState((draft: LocalState) => {
    if (typeof next === "function") next(draft[key]);
    else draft[key] = next;
  });
}

// ============================================
// STORE UTILITIES
// ============================================

/**
 * Reset store to initial state
 */
export function resetStore(): void {
  setState(reconcile(emptyState()));
}
