import type { EntityRegistryEntry } from "@glasshome/ha-types";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { createMemo, createRoot, flush } from "solid-js";
import { resetStore, setState } from "../core/store";
import { getEntityView } from "./views";

const NOW = "2026-12-24T00:00:00.000Z";
const LINKS = 524_288;
const VOLUME = 4;

const [DEN, KITCHEN, LOFT] = ["media_player.den", "media_player.kitchen", "media_player.loft"];

function player(id: string, platform: string | null, attributes: Record<string, unknown>): void {
  setState((s) => {
    s.entities[id] = {
      entity_id: id,
      state: "idle",
      attributes,
      last_changed: NOW,
      last_updated: NOW,
      context: { id: "c", parent_id: null, user_id: null },
    };
    if (platform !== null) {
      s.entityRegistry[id] = { entity_id: id, platform } as EntityRegistryEntry;
    }
  });
  flush();
}

const links = (id: string) => getEntityView(id)?.options.members;

beforeEach(() => {
  player(DEN, "sonos", { supported_features: LINKS | VOLUME });
  player(KITCHEN, "sonos", { supported_features: LINKS });
});
afterEach(() => resetStore());

test("a player can link with the players of its own integration that can link, itself included", () => {
  player("media_player.bath", "sonos", { supported_features: VOLUME });
  player("media_player.tv", "cast", { supported_features: LINKS });
  player("light.den", "sonos", { supported_features: LINKS });
  expect(links(DEN)).toEqual([DEN, KITCHEN]);
  expect(links("media_player.tv")).toEqual(["media_player.tv"]);
  expect(getEntityView("media_player.bath")?.options).not.toHaveProperty("members");
});

test("who it can link with comes in one order, whichever player the home names first", () => {
  player("media_player.attic", "sonos", { supported_features: LINKS });
  expect(links(DEN)).toEqual(["media_player.attic", DEN, KITCHEN]);
});

test("a player of an integration the home does not name offers nobody", () => {
  player(LOFT, null, { supported_features: LINKS });
  player("media_player.attic", null, { supported_features: LINKS });
  expect(getEntityView(LOFT)?.options).not.toHaveProperty("members");
  expect(links(DEN)).toEqual([DEN, KITCHEN]);
});

test("the features the registry names win, as they do in the view", () => {
  player(LOFT, "sonos", { supported_features: 0 });
  setState((s) => {
    s.entityRegistry[LOFT] = {
      entity_id: LOFT,
      platform: "sonos",
      supported_features: LINKS,
    } as EntityRegistryEntry;
  });
  flush();
  expect(getEntityView(LOFT)?.can.members).toBe(true);
  expect(links(DEN)).toEqual([DEN, KITCHEN, LOFT]);
});

test("a tracked view follows a new player and ignores another one's volume", () => {
  let builds = 0;
  const { view, dispose } = createRoot((dispose) => ({
    dispose,
    view: createMemo(() => {
      builds++;
      return getEntityView(DEN);
    }),
  }));
  expect(view()?.options.members).toEqual([DEN, KITCHEN]);
  player(KITCHEN, "sonos", { supported_features: LINKS, volume_level: 0.4 });
  expect(view()?.options.members).toEqual([DEN, KITCHEN]);
  expect(builds).toBe(1);
  player(LOFT, "sonos", { supported_features: LINKS });
  expect(view()?.options.members).toEqual([DEN, KITCHEN, LOFT]);
  expect(builds).toBe(2);
  dispose();
});
