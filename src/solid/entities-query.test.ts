import type { EntityRegistryEntry } from "@glasshome/ha-types";
import type { Kind } from "@glasshome/widget-contract";
import { afterEach, beforeEach, expect, expectTypeOf, test } from "bun:test";
import { createRoot, flush, type Accessor } from "solid-js";
import { resetStore, setState } from "../core/store";
import type { EntityView } from "../core/types";
import { type EntityTarget, useEntities } from "./hooks";

const NOW = "2026-12-06T00:00:00.000Z";

function registryRow(entity_id: string, area_id: string): EntityRegistryEntry {
  return {
    aliases: [],
    area_id,
    capabilities: null,
    categories: {},
    config_entry_id: "cfg",
    config_subentry_id: null,
    created_at: NOW,
    device_class: null,
    device_id: null,
    disabled_by: null,
    entity_category: null,
    entity_id,
    has_entity_name: false,
    hidden_by: null,
    icon: null,
    id: `reg-${entity_id}`,
    labels: [],
    modified_at: NOW,
    name: null,
    options: {},
    original_device_class: null,
    original_icon: null,
    original_name: null,
    platform: "test",
    previous_unique_id: null,
    suggested_object_id: null,
    supported_features: 0,
    translation_key: null,
    unique_id: entity_id,
    unit_of_measurement: null,
  };
}

beforeEach(() => {
  setState((s) => {
    for (const [id, value] of [
      ["switch.kettle", "off"],
      ["input_boolean.guest", "on"],
      ["scene.evening", "unknown"],
      ["script.night", "off"],
      ["light.porch", "on"],
    ] as const)
      s.entities[id] = {
        entity_id: id,
        state: value,
        attributes: {},
        last_changed: NOW,
        last_updated: NOW,
        context: { id: "c", parent_id: null, user_id: null },
      };
    s.areas.porch = {
      id: "porch",
      name: "Porch",
      normalized_name: "porch",
      created_at: NOW,
      modified_at: NOW,
      aliases: [],
      floor_id: null,
      humidity_entity_id: null,
      icon: null,
      labels: [],
      picture: null,
      temperature_entity_id: null,
    };
    s.entityRegistry["light.porch"] = registryRow("light.porch", "porch");
    s.entityRegistry["switch.gone"] = registryRow("switch.gone", "porch");
  });
  flush();
});

afterEach(() => resetStore());

const ids = (target: EntityTarget<Kind>) =>
  createRoot((dispose) => {
    const found = useEntities(target);
    flush();
    const result = found().map((e) => e.id);
    dispose();
    return result;
  });

test("a kind query lists aliased ids under their kind, sorted by id", () => {
  expect(ids({ kind: "switch" })).toEqual(["input_boolean.guest", "switch.kettle"]);
  expect(ids({ kind: "scene" })).toEqual(["scene.evening", "script.night"]);
});

test("an area query lists the ids the store holds", () => {
  expect(ids({ area: "porch" })).toEqual(["light.porch"]);
  expect(ids({ area: "nowhere" })).toEqual([]);
});

test("a kind and an area give the overlap; an empty query gives every entity", () => {
  expect(ids({ kind: "switch", area: "porch" })).toEqual([]);
  expect(ids({ kind: "light", area: "porch" })).toEqual(["light.porch"]);
  expect(ids({})).toHaveLength(5);
});

test("ids keep their given order", () => {
  expect(ids(["switch.kettle", "light.porch"])).toEqual(["switch.kettle", "light.porch"]);
});

test("a query follows the store", () => {
  let dispose = () => {};
  const found = createRoot((d) => {
    dispose = d;
    return useEntities(() => ({ kind: "switch" }));
  });
  flush();
  expect(found().map((e) => e.id)).toEqual(["input_boolean.guest", "switch.kettle"]);
  setState((s) => {
    s.entities["switch.lamp"] = {
      entity_id: "switch.lamp",
      state: "on",
      attributes: {},
      last_changed: NOW,
      last_updated: NOW,
      context: { id: "c", parent_id: null, user_id: null },
    };
  });
  flush();
  expect(found().map((e) => e.id)).toEqual(["input_boolean.guest", "switch.kettle", "switch.lamp"]);
  dispose();
});

function typeChecks() {
  expectTypeOf(useEntities({ kind: "light" })).toEqualTypeOf<
    Accessor<readonly EntityView<"light">[]>
  >();
  // @ts-expect-error a kind outside the contract's list
  useEntities({ kind: "lamp" });
}
void typeChecks;
