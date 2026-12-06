import type { EntityRegistryEntry } from "@glasshome/ha-types";
import { deep } from "solid-js";
import { deepEqual } from "../core/equal";
import { state } from "../core/store";
import type { AreaId, EntityId, EntityView, HassEntity, RawEntityView } from "../core/types";
import { rawEntityViewOf, toEntityView } from "../home-assistant/fields";

const rawViews = new WeakMap<EntityView, RawEntityView>();

function areaIdOf(registry: EntityRegistryEntry | undefined): AreaId | null {
  const own = registry?.area_id ?? null;
  if (own !== null || !registry?.device_id) return own;
  return state.devices[registry.device_id]?.area_id ?? null;
}

export function buildEntityView(
  entity: HassEntity,
  registry: EntityRegistryEntry | undefined,
): EntityView {
  const raw = rawEntityViewOf(entity, registry, areaIdOf(registry));
  const view = toEntityView(raw);
  rawViews.set(view, raw);
  return view;
}

/** The view as the home's own records give it, for the readers that need the home's words. */
export function rawEntityView(view: EntityView): RawEntityView | undefined {
  return rawViews.get(view);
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
  const view = buildEntityView(deep(entity), registry && deep(registry));
  // Nested values stay store proxies: a widget cannot mutate the store through them, and one
  // that tracks them itself still sees in-place changes.
  const attributes = view.attributes as Record<string, unknown>;
  for (const key in attributes) {
    const value = attributes[key];
    if (value !== null && typeof value === "object") {
      attributes[key] = (entity.attributes as Record<string, unknown>)[key];
    }
  }
  if (registry) {
    view.labels = registry.labels ?? [];
    view.aliases = registry.aliases ?? [];
  }
  return view;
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

/** Equal when everything a reader renders is equal by value; lastUpdated and context are heartbeat noise. */
export function entityViewEquals(a: EntityView | undefined, b: EntityView | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const { lastChanged: changedA, lastUpdated: _updatedA, context: _contextA, ...restA } = a;
  const { lastChanged: changedB, lastUpdated: _updatedB, context: _contextB, ...restB } = b;
  return Object.is(changedA.getTime(), changedB.getTime()) && deepEqual(restA, restB);
}
