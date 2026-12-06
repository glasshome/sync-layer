import { afterEach, expect, test } from "bun:test";
import { flush } from "solid-js";
import { resetStore, setState } from "../core/store";
import { withCommandFacts } from "./command-facts";

const NOW = "2026-12-06T00:00:00.000Z";

function seed(id: string, features: number) {
  setState((s) => {
    s.entities[id] = {
      entity_id: id,
      state: "open",
      attributes: { supported_features: features },
      last_changed: NOW,
      last_updated: NOW,
      context: { id: "c", parent_id: null, user_id: null },
    };
  });
  flush();
}

afterEach(() => resetStore());

test("the host reads which slats step and which stop, over anything a widget sent", () => {
  seed("cover.blind", 1 | 2 | 16 | 32 | 64);
  seed("cover.shade", 1 | 2 | 128);
  const rpc = withCommandFacts({
    kind: "cover",
    command: "tilt",
    entityIds: ["cover.blind", "cover.shade"],
    value: 100,
    facts: { steppedTilt: ["cover.shade"] },
  });
  expect(rpc.facts).toEqual({ steppedTilt: ["cover.blind"], stopsTilt: ["cover.blind"] });
  expect(
    withCommandFacts({ kind: "light", command: "power", entityIds: ["light.a"], facts: {} }),
  ).not.toHaveProperty("facts");
});
