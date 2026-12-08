import type { AreaEntry, DeviceEntry, EntityRegistryEntry } from "@glasshome/ha-types";
import type { FloorRegistryEntry, LabelRegistryEntry } from "../core/types";

/** The registry fields a widget may read, per registry: the view builders read rows as these picks, and a sealed realm sends no other. */
export const WIDGET_REGISTRY_KEYS = {
  entityRegistry: [
    "entity_id",
    "name",
    "icon",
    "area_id",
    "device_id",
    "platform",
    "translation_key",
    "unique_id",
    "disabled_by",
    "hidden_by",
    "entity_category",
    "labels",
    "aliases",
    "device_class",
    "unit_of_measurement",
    "supported_features",
  ],
  devices: ["id", "name", "name_by_user", "manufacturer", "model", "sw_version", "area_id"],
  areas: [
    "id",
    "name",
    "normalized_name",
    "aliases",
    "floor_id",
    "icon",
    "picture",
    "labels",
    "temperature_entity_id",
    "humidity_entity_id",
  ],
  floors: ["floor_id", "name", "level", "icon", "aliases"],
  labels: ["label_id", "name", "color", "icon", "description"],
} as const satisfies {
  entityRegistry: readonly (keyof EntityRegistryEntry)[];
  devices: readonly (keyof DeviceEntry)[];
  areas: readonly (keyof AreaEntry)[];
  floors: readonly (keyof FloorRegistryEntry)[];
  labels: readonly (keyof LabelRegistryEntry)[];
};

type Keys<R extends keyof typeof WIDGET_REGISTRY_KEYS> = (typeof WIDGET_REGISTRY_KEYS)[R][number];

export type WidgetEntityRow = Pick<EntityRegistryEntry, Keys<"entityRegistry">>;
export type WidgetDeviceRow = Pick<DeviceEntry, Keys<"devices">>;
export type WidgetAreaRow = Pick<AreaEntry, Keys<"areas">>;
