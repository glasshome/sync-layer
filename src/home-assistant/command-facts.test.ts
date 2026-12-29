import { afterEach, expect, test } from "bun:test";
import { flush } from "solid-js";
import { resetStore, setState } from "../core/store";
import { withCommandFacts } from "./command-facts";

const NOW = "2026-12-06T00:00:00.000Z";

function seed(id: string, features: number, attributes: Record<string, unknown> = {}) {
  setState((s) => {
    s.entities[id] = {
      entity_id: id,
      state: "open",
      attributes: { supported_features: features, ...attributes },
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

const [DEN, KITCHEN, LOFT] = ["media_player.den", "media_player.kitchen", "media_player.loft"];

const linkFrom = (id: string, ...others: string[]) =>
  withCommandFacts({
    kind: "media_player",
    command: "members",
    entityIds: [id],
    value: others,
    facts: { groups: { [id]: ["media_player.a_widget_said_so"] } },
  }).facts;

test("the host reads a player's group, over anything a widget sent", () => {
  seed(DEN, 524_288, { group_members: [DEN, KITCHEN] });
  seed(KITCHEN, 524_288, { group_members: [DEN, KITCHEN] });
  expect(linkFrom(KITCHEN)).toEqual({ groups: { [KITCHEN]: [DEN, KITCHEN] } });
});

test("the host reads the group of every player a link names", () => {
  seed(DEN, 524_288, { group_members: [DEN] });
  seed(KITCHEN, 524_288, { group_members: [LOFT, KITCHEN] });
  expect(linkFrom(DEN, DEN, KITCHEN)).toEqual({
    groups: { [DEN]: [DEN], [KITCHEN]: [LOFT, KITCHEN] },
  });
});

test("a player on its own is a group of one, however the home says it", () => {
  for (const group_members of [undefined, null, [], [DEN], ["listener_not_in_hass-bar", DEN]]) {
    seed(DEN, 524_288, { group_members });
    expect(linkFrom(DEN)).toEqual({ groups: { [DEN]: [DEN] } });
  }
  expect(linkFrom("media_player.gone")).toEqual({
    groups: { "media_player.gone": ["media_player.gone"] },
  });
});

test("a player that lists only the others still belongs to its group", () => {
  seed(DEN, 524_288, { group_members: [KITCHEN] });
  expect(linkFrom(DEN)).toEqual({ groups: { [DEN]: [DEN, KITCHEN] } });
});
