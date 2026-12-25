import type { Kind } from "@glasshome/widget-contract";
import { deep } from "solid-js";
import { deepEqual } from "../core/equal";
import { state } from "../core/store";
import type { AreaId, EntityId, EntityView, HassEntity, RawEntityView } from "../core/types";
import type { WidgetEntityRow } from "../home-assistant/widget-registry";
import { rawEntityViewOf } from "../home-assistant/fields";
import { homeAssistantAdapter } from "../home-assistant";
import type { ViewFacts } from "../home-assistant/abilities";
import { toEntityView } from "../home-assistant/view";
import { linkablePlayers } from "./player-links";

const rawViews = new WeakMap<EntityView, () => RawEntityView>();

function areaIdOf(registry: WidgetEntityRow | undefined): AreaId | null {
  const own = registry?.area_id ?? null;
  if (own !== null || !registry?.device_id) return own;
  return state.devices[registry.device_id]?.area_id ?? null;
}

const homeUnit = (): ViewFacts => ({
  fahrenheit: state.config?.unit_system?.temperature?.includes("F") ?? false,
});

const FACTS: { readonly [K in Kind]?: (id: EntityId) => ViewFacts } = {
  climate: homeUnit,
  water_heater: homeUnit,
  media_player: (id) => ({ players: linkablePlayers(id) }),
};

/** Only the kinds that use a home fact read it, so no other view tracks the records behind it. */
function viewFactsOf(raw: RawEntityView): ViewFacts {
  const kind = homeAssistantAdapter.kindOf(raw.id);
  return (kind && FACTS[kind]?.(raw.id)) ?? {};
}

function viewOf(raw: RawEntityView, later: () => RawEntityView = () => raw): EntityView {
  const view = toEntityView(raw, viewFactsOf(raw));
  rawViews.set(view, later);
  return view;
}

export function buildEntityView(
  entity: HassEntity,
  registry: WidgetEntityRow | undefined,
): EntityView {
  return viewOf(rawEntityViewOf(entity, registry, areaIdOf(registry)));
}

/** The view as the home's own records give it, for the readers that need the home's words. */
export function rawEntityView(view: EntityView): RawEntityView | undefined {
  return rawViews.get(view)?.();
}

/**
 * Get or build an EntityView
 */
export function getEntityView(entityId: EntityId): EntityView | undefined {
  const entity = state.entities[entityId];
  if (!entity) {
    return undefined;
  }
  const registry = state.entityRegistry[entityId];
  // One subscription per record, then plain reads: the view is rebuilt whole on any change anyway,
  // and a store read per field costs a signal each.
  const read = () => rawOf(entity, registry);
  // The raw view is built again only for a reader that asks for it, so a realm holds one view per entity.
  return viewOf(read(), read);
}

function rawOf(entity: HassEntity, registry: WidgetEntityRow | undefined): RawEntityView {
  const raw = rawEntityViewOf(deep(entity), registry && deep(registry), areaIdOf(registry));
  // Nested values stay store proxies: a reader cannot mutate the store through them, and one
  // that tracks them itself still sees in-place changes.
  const attributes = raw.attributes as Record<string, unknown>;
  for (const key in attributes) {
    const value = attributes[key];
    if (value !== null && typeof value === "object") {
      attributes[key] = (entity.attributes as Record<string, unknown>)[key];
    }
  }
  if (registry) {
    raw.labels = registry.labels ?? [];
    raw.aliases = registry.aliases ?? [];
  }
  return raw;
}

/**
 * Get multiple entity views
 */
export function getEntityViews(entityIds: EntityId[]): EntityView[] {
  const views: EntityView[] = [];
  for (const id of entityIds) {
    const view = getEntityView(id);
    if (view) {
      views.push(view);
    }
  }
  return views;
}

/** Equal when every typed field a reader renders is equal by value; lastUpdated is heartbeat noise. */
export function entityViewEquals(a: EntityView | undefined, b: EntityView | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const { lastUpdated: _updatedA, ...restA } = a;
  const { lastUpdated: _updatedB, ...restB } = b;
  return deepEqual(restA, restB);
}
