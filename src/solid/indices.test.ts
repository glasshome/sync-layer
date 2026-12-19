import { afterEach, expect, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import { resetStore, setState } from "../core/store";
import { byDomain } from "./indices";

afterEach(() => resetStore());

test("byDomain groups raw domains and adds each aliased id under its kind", () => {
  setState((s) => {
    for (const id of ["switch.kettle", "input_boolean.guest", "scene.evening", "script.night"])
      s.entities[id] = {
        entity_id: id,
        state: "off",
        attributes: {},
        last_changed: "2026-12-06T00:00:00.000Z",
        last_updated: "2026-12-06T00:00:00.000Z",
        context: { id: "c", parent_id: null, user_id: null },
      };
  });
  flush();
  createRoot((dispose) => {
    const index = byDomain();
    expect(index.input_boolean).toEqual(["input_boolean.guest"]);
    expect(index.switch).toEqual(["input_boolean.guest", "switch.kettle"]);
    expect(index.script).toEqual(["script.night"]);
    expect(index.scene).toEqual(["scene.evening", "script.night"]);
    dispose();
  });
});
