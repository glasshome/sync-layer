/**
 * Core type definitions for @glasshome/sync-layer
 *
 * This file defines types that are:
 * 1. **Used from ha-types**: WebSocket commands, events, registry entries
 * 2. **Runtime data structures**: Entity states, device/area/floor/label registries
 * 3. **Sync-layer specific**: EntityView, views
 *
 * @packageDocumentation
 */

import type { AreaEntry, DeviceEntry, EntityCategory } from "@glasshome/ha-types";
import type {
  Command,
  CommandOf,
  DeviceClassOf,
  Kind,
  Reach,
  StateOf,
} from "@glasshome/widget-contract";

// ============================================
// BASIC TYPES
// ============================================

/** What a watch reports when its source fails: a kind, never an Error or its message. */
export type WatchError = { kind: "refused" | "failed" | (string & {}) };

/** What `field.entity(kind)` stores: no entity, or one id. */
export type EntityRef<K extends Kind> = (readonly [] | readonly [string]) & {
  readonly __kind?: K;
};

/**
 * Unique entity identifier (e.g., "light.living_room")
 */
export type EntityId = string;

/**
 * Domain extracted from entity_id (e.g., "light")
 */
export type EntityDomain = string;

/**
 * Unique device identifier (UUID)
 */
export type DeviceId = string;

/**
 * Unique area identifier
 */
export type AreaId = string;

/**
 * Floor identifier
 */
export type FloorId = string;

/**
 * Label identifier
 */
export type LabelId = string;

// ============================================
// ENTITY STATE (Runtime Data Structures)
// ============================================

/**
 * Runtime entity state from Home Assistant
 *
 * This represents the live state of an entity as received
 * from the WebSocket API's `get_states` command or `subscribe_entities` subscription.
 */
export interface HassEntity {
  /** Unique entity identifier */
  entity_id: EntityId;
  /** Current state value (e.g., "on", "off", "23.5") */
  state: string;
  /** Entity attributes, as Home Assistant sends them */
  // oxlint-disable-next-line typescript/no-explicit-any -- Home Assistant attributes are open; widgets read them only through widget-sdk/hass
  attributes: Record<string, any>;
  /** ISO 8601 timestamp of last state change */
  last_changed: string;
  /** ISO 8601 timestamp of last update */
  last_updated: string;
  /** Event context */
  context: {
    /** Context ID */
    id: string;
    /** Parent context ID */
    parent_id: string | null;
    /** User ID that triggered the change */
    user_id: string | null;
  };
}

// ============================================
// REGISTRY TYPES (Runtime Data Structures)
// ============================================
// These types are imported from @glasshome/ha-types

/**
 * Device registry entry
 *
 * @alias DeviceEntry
 */
export type DeviceRegistryEntry = DeviceEntry;

/**
 * Area registry entry
 *
 * @alias AreaEntry
 * @note AreaEntry uses 'id' field, not 'area_id'
 */
export type AreaRegistryEntry = AreaEntry;

/**
 * Floor registry entry
 *
 * Response structure from `config/floor_registry/list`
 */
export interface FloorRegistryEntry {
  /** Unique floor identifier */
  floor_id: FloorId;
  /** Floor name */
  name: string;
  /** Floor level (integer, 0 = ground floor) */
  level: number;
  /** Floor icon */
  icon: string | null;
  /** Floor aliases */
  aliases: string[];
  /** Created timestamp */
  created_at: string;
  /** Modified timestamp */
  modified_at: string;
}

/**
 * Label registry entry
 *
 * Response structure from `config/label_registry/list`
 */
export interface LabelRegistryEntry {
  /** Unique label identifier */
  label_id: LabelId;
  /** Label name */
  name: string;
  /** Label color (hex) */
  color: string | null;
  /** Label icon */
  icon: string | null;
  /** Label description */
  description: string | null;
  /** Created timestamp */
  created_at: string;
  /** Modified timestamp */
  modified_at: string;
}

// ============================================
// STATISTICS (Runtime Data Structures)
// ============================================

/**
 * Statistics metadata
 *
 * Response structure from `recorder/get_statistics_metadata`
 */
export interface StatisticMetadata {
  /** Statistic ID */
  statistic_id: string;
  /** Data source */
  source: string;
  /** Unit of measurement */
  unit_of_measurement: string | null;
  /** Whether statistic has mean values */
  has_mean: boolean;
  /** Whether statistic has sum values */
  has_sum: boolean;
  /** Display name */
  name: string | null;
}

/**
 * Statistics data point
 *
 * Response structure from `recorder/statistics_during_period`
 */
export interface StatisticData {
  /** Statistic ID */
  statistic_id: string;
  /** Period start (ISO 8601) */
  start: string;
  /** Period end (ISO 8601) */
  end: string;
  /** Mean value */
  mean?: number;
  /** Minimum value */
  min?: number;
  /** Maximum value */
  max?: number;
  /** Last reset timestamp */
  last_reset?: string;
  /** State value */
  state?: number;
  /** Sum value */
  sum?: number;
}

// ============================================
// ENTITY VIEW (sync-layer specific)
// ============================================

/** The view as the home's own records give it: Home Assistant's attributes and registry fields. */
export interface RawEntityView {
  id: EntityId;
  domain: EntityDomain;
  state: string;
  /** Home Assistant attributes, minus the keys lifted into `deviceClass`, `unitOfMeasurement`, `friendlyName` and `icon`. */
  attributes: Omit<
    // oxlint-disable-next-line typescript/no-explicit-any -- Home Assistant attributes are open; widgets read them only through widget-sdk/hass
    Record<string, any>,
    "device_class" | "unit_of_measurement" | "friendly_name" | "icon"
  >;
  lastChanged: Date;
  lastUpdated: Date;
  context: {
    id: string;
    parentId: string | null;
    userId: string | null;
  };
  name: string;
  friendlyName: string;
  areaId: AreaId | null;
  deviceId: DeviceId | null;
  platform: string;
  /** Home Assistant's translation key for this entity, which names its state texts */
  translationKey?: string | null;
  isDisabled: boolean;
  isHidden: boolean;
  icon: string | null;
  iconSource: "registry" | "attribute" | "default";
  entityCategory: EntityCategory | null;
  labels: LabelId[];
  aliases: string[];
  deviceClass?: string | null;
  unitOfMeasurement?: string | null;
  supportedFeatures?: number;
}

/** A numeric span a ranged command takes. */
export type CommandRange = { min: number; max: number; step: number };

/** What a widget reads of one entity of kind K, in GlassHome words; `state` is null with no reading, and `reach` says whether the home can reach the device. */
export type KindEntityView<K extends Kind> = {
  id: EntityId;
  kind: K;
  state: StateOf<K> | null;
  reach: Reach;
  on: boolean;
  name: string;
  friendlyName: string;
  areaId: AreaId | null;
  deviceId: DeviceId | null;
  icon: string | null;
  deviceClass: Exclude<DeviceClassOf<K>, undefined> | null;
  unitOfMeasurement: string | null;
  lastChanged: Date;
  lastUpdated: Date;
  labels: readonly string[];
  aliases: readonly string[];
  level?: number;
  color?: { h: number; s: number };
  colorTemp?: number;
  effect?: string;
  position?: number;
  tilt?: number;
  open?: boolean;
  locked?: boolean;
  setpoint?: number | { low: number; high: number };
  value?: number;
  mode?: string;
  preset?: string;
  fanMode?: string;
  oscillating?: boolean;
  option?: string;
  direction?: string;
  activity?: string;
  current?: number;
  humidity?: number;
  volume?: number;
  muted?: boolean;
  playing?: boolean;
  shuffle?: boolean;
  repeat?: string;
  soundMode?: string;
  /** Everyone a player plays with, itself included, the leader first. */
  members?: readonly string[];
  media?: {
    title?: string;
    artist?: string;
    album?: string;
    duration?: number;
    position?: number;
    positionAt?: Date;
  };
  source?: string;
  /** What a player plays from, by a name people know: its app, else its source. */
  playsFrom?: string;
  battery?: number;
  picture?: string;
  /** `live` names the live transport the camera offers, when it offers one. */
  stream?: { snapshot: string; mjpeg?: string; live?: "webrtc" | "hls" };
  brand?: string;
  model?: string;
  motionDetection?: boolean;
  feelsLike?: number;
  uvIndex?: number;
  wind?: { speed: number; bearing?: number; unit: string };
  pressure?: { value: number; unit: string };
  visibility?: { value: number; unit: string };
  can: Readonly<Partial<Record<CommandOf<K>, boolean>>>;
  options: Readonly<Partial<Record<CommandOf<K>, readonly string[]>>>;
  range: Readonly<Partial<Record<CommandOf<K>, CommandRange>>>;
};

/** An entity of no GlassHome kind (a Home Assistant automation or helper): its own domain word, never on, no command. */
export type OtherEntityView = Omit<
  KindEntityView<Kind>,
  "kind" | "state" | "on" | "deviceClass" | "can" | "options" | "range"
> & {
  kind: string;
  state: string | null;
  on: false;
  deviceClass: null;
  can: Readonly<Partial<Record<Command, never>>>;
  options: Readonly<Partial<Record<Command, never>>>;
  range: Readonly<Partial<Record<Command, never>>>;
};

/** One entity's view: of kind K, or with no kind argument any entity, one of no kind included. */
export type EntityView<K extends Kind = Kind> = [Kind] extends [K]
  ? KindEntityView<Kind> | OtherEntityView
  : KindEntityView<K>;

/** What `field.entities(kind)` stores: entity ids of one kind. */
export type EntityList<K extends Kind> = readonly string[] & { readonly __kind?: K };

// ============================================
// DEVICE VIEW (sync-layer specific)
// ============================================

/** What a widget shows of a device. */
export interface DeviceView {
  id: DeviceId;
  /** The homeowner's name for the device, else the integration's. */
  name: string;
  manufacturer: string | null;
  model: string | null;
  swVersion: string | null;
  areaId: AreaId | null;
}

// ============================================
// AREA VIEW (sync-layer specific)
// ============================================

/**
 * Area view combining registry data with computed entities and devices
 */
export interface AreaView {
  // ========== Registry Data ==========
  /** Unique area identifier */
  id: AreaId;
  /** Area name */
  name: string;
  /** Normalized area name (for searching) */
  normalizedName: string;
  /** Area aliases */
  aliases: string[];
  /** Floor ID this area belongs to */
  floorId: FloorId | null;
  /** Area icon */
  icon: string | null;
  /** Area picture, a loadable URL */
  picture: string | null;
  /** Labels applied to this area */
  labels: LabelId[];
  /** Temperature entity ID for this area */
  temperatureEntityId: EntityId | null;
  /** Humidity entity ID for this area */
  humidityEntityId: EntityId | null;

  // ========== Computed (via Query Engine) ==========
  /** Entities in this area (direct + via devices) - uses query engine */
  entities: EntityView[];
  /** Devices in this area */
  devices: DeviceView[];
  /** Entity IDs for fast lookups */
  entityIds: EntityId[];
  /** Device IDs for fast lookups */
  deviceIds: DeviceId[];
}

// ============================================
// CONNECTION STATE
// ============================================

/**
 * WebSocket connection state
 */
export type ConnectionState =
  | "connecting"
  | "connected"
  | "disconnected"
  | "reconnecting"
  | "error";

// ============================================
// UTILITY TYPES
// ============================================

// ============================================
// TYPE GUARDS
// ============================================

/**
 * Extract domain from entity ID
 */
export function extractDomain(entityId: EntityId): EntityDomain {
  return entityId.split(".")[0] ?? "";
}
