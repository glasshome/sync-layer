import type { Kind } from "@glasshome/widget-contract";
import type { AreaId, HassEntity, RawEntityView } from "../core/types";
import { extractDomain } from "../core/types";
import type { WidgetEntityRow } from "./widget-registry";
import type { SunReading } from "../home/daylight";

function resolveIcon(
  entity: HassEntity,
  registry: WidgetEntityRow | undefined,
): { icon: string | null; source: "registry" | "attribute" } | null {
  if (registry?.icon) return { icon: registry.icon, source: "registry" };
  if (entity.attributes?.icon) return { icon: entity.attributes.icon, source: "attribute" };
  return null;
}

const NO_REGISTRY = {
  deviceId: null,
  platform: "unknown",
  translationKey: null,
  isDisabled: false,
  isHidden: false,
  entityCategory: null,
  labels: [],
  aliases: [],
} as const;

function registryFields(registry: WidgetEntityRow | undefined) {
  if (!registry) return { ...NO_REGISTRY, labels: [], aliases: [] };
  return {
    deviceId: registry.device_id ?? null,
    platform: registry.platform ?? NO_REGISTRY.platform,
    translationKey: registry.translation_key ?? null,
    isDisabled: registry.disabled_by !== null && registry.disabled_by !== undefined,
    isHidden: registry.hidden_by !== null && registry.hidden_by !== undefined,
    entityCategory: registry.entity_category ?? null,
    labels: registry.labels ?? [],
    aliases: registry.aliases ?? [],
  };
}

function contextOf(entity: HassEntity): RawEntityView["context"] {
  return {
    id: entity.context?.id ?? "",
    parentId: entity.context?.parent_id ?? null,
    userId: entity.context?.user_id ?? null,
  };
}

/** The feature bits of an entity: the registry's when it names them, else the state's. */
export const featuresOf = (
  entity: HassEntity | undefined,
  registry: WidgetEntityRow | undefined,
): number | undefined => registry?.supported_features ?? entity?.attributes?.supported_features;

/** The view as Home Assistant's state and registry rows give it; `areaId` comes resolved, a device's area included. */
export function rawEntityViewOf(
  entity: HassEntity,
  registry: WidgetEntityRow | undefined,
  areaId: AreaId | null,
): RawEntityView {
  // A partial entity from a reconnect race may arrive without attributes or context.
  const attributes = entity.attributes ?? {};
  const friendlyName = attributes.friendly_name ?? registry?.name ?? entity.entity_id;
  const iconResolution = resolveIcon(entity, registry);
  const {
    device_class: _dc,
    unit_of_measurement: _uom,
    friendly_name: _fn,
    icon: _icon,
    ...restAttributes
  } = attributes;

  return {
    id: entity.entity_id,
    domain: extractDomain(entity.entity_id),
    state: entity.state,
    attributes: restAttributes,
    lastChanged: new Date(entity.last_changed),
    lastUpdated: new Date(entity.last_updated),
    context: contextOf(entity),
    name: registry?.name ?? friendlyName,
    friendlyName,
    areaId,
    ...registryFields(registry),
    icon: iconResolution?.icon ?? null,
    iconSource: iconResolution?.source ?? "default",
    deviceClass: registry?.device_class ?? attributes.device_class ?? null,
    unitOfMeasurement: registry?.unit_of_measurement ?? attributes.unit_of_measurement ?? null,
    supportedFeatures: featuresOf(entity, registry),
  };
}

type StateField = "mode" | "preset" | "fanMode" | "activity";

const STATE_ATTRIBUTES: { readonly [K in Kind]?: { readonly [F in StateField]?: string } } = {
  climate: { preset: "preset_mode", fanMode: "fan_mode", activity: "hvac_action" },
  fan: { preset: "preset_mode" },
  humidifier: { mode: "mode", activity: "action" },
};

/** The attribute whose words `translateState` reads for a field; none where the field is the state itself. */
export function stateAttribute(kind: Kind, field: StateField): string | undefined {
  return STATE_ATTRIBUTES[kind]?.[field];
}

/** The sun entity's row in the words `daylightFrom` reads; undefined without a row. */
export function sunReading(row: HassEntity | undefined): SunReading | undefined {
  if (!row) return undefined;
  const attributes = row.attributes ?? {};
  return {
    state: row.state,
    elevation: typeof attributes.elevation === "number" ? attributes.elevation : undefined,
    rising: typeof attributes.rising === "boolean" ? attributes.rising : undefined,
    nextRising: typeof attributes.next_rising === "string" ? attributes.next_rising : undefined,
    nextSetting: typeof attributes.next_setting === "string" ? attributes.next_setting : undefined,
  };
}
