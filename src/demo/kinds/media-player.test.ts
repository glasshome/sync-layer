import { describe, expect, test } from "bun:test";
import { createDemoModel } from "../sim/model";
import { worldFor } from "../world/world";
import { KINDS } from "./index";
import type { DeviceSpec } from "./types";

const T = Date.parse("2026-06-21T12:00:00Z");
const GROUPING = 524288;

const player = (key: string, params: Record<string, unknown>): DeviceSpec => ({
  key,
  kind: "media_player",
  name: key,
  areaId: null,
  manufacturer: "x",
  model: "y",
  params: { tracks: [], ...params },
});

function home() {
  const model = createDemoModel(
    [
      player("living", { tracks: [{ title: "Night Drive" }, { title: "Harbour" }] }),
      player("kitchen", {}),
      player("bedroom", {}),
      player("tv", { deviceClass: "tv", tracks: [{ title: "The Long Coast" }] }),
    ],
    KINDS,
    { startMs: T, world: worldFor("UTC", 1, T) },
  );
  const id = (key: string) => `media_player.${key}`;
  return {
    model,
    ask: (service: string, key: string, data: Record<string, unknown> = {}) =>
      model.dispatch({ domain: "media_player", service, data, entityIds: [id(key)] }),
    link: (key: string, ...others: string[]) =>
      model.dispatch({
        domain: "media_player",
        service: "join",
        data: { group_members: others.map(id) },
        entityIds: [id(key)],
      }),
    group: (key: string) => {
      const members = model.project()[id(key)]?.attributes.group_members;
      return (members as string[] | undefined)?.map((member) => member.split(".")[1]).join(" + ");
    },
    plays: (key: string) => {
      const seen = model.project()[id(key)];
      return [seen?.state, seen?.attributes.media_title].filter(Boolean).join(": ");
    },
    says: (key: string, attribute: string) => model.project()[id(key)]?.attributes[attribute],
  };
}

describe("speakers that play together", () => {
  test("a speaker alone names itself, also while off, and a television names nobody", () => {
    const h = home();
    expect([h.group("living"), h.group("kitchen"), h.group("tv")]).toEqual([
      "living",
      "kitchen",
      undefined,
    ]);
    h.ask("turn_off", "living");
    expect(h.group("living")).toBe("living");
    expect(Number(h.says("living", "supported_features")) & GROUPING).toBe(GROUPING);
    expect(Number(h.says("tv", "supported_features")) & GROUPING).toBe(0);
  });

  test("each names the whole group, its leader first", () => {
    const h = home();
    h.link("living", "kitchen");
    h.link("living", "kitchen", "bedroom");
    for (const key of ["living", "kitchen", "bedroom"])
      expect(h.group(key)).toBe("living + kitchen + bedroom");
  });

  test("they play one song, whoever is asked, each at its own volume", () => {
    const h = home();
    h.ask("media_play", "living");
    h.link("living", "kitchen");
    expect(h.plays("kitchen")).toBe("playing: Night Drive");
    h.model.advanceTo(T + 10_000);
    expect(h.says("kitchen", "media_position")).toBe(10);
    h.ask("media_next_track", "kitchen");
    h.ask("volume_set", "kitchen", { volume_level: 0.9 });
    expect([h.plays("living"), h.plays("kitchen")]).toEqual([
      "playing: Harbour",
      "playing: Harbour",
    ]);
    expect([h.says("living", "volume_level"), h.says("kitchen", "volume_level")]).toEqual([
      0.4, 0.9,
    ]);
    h.ask("media_pause", "living");
    expect(h.plays("kitchen")).toBe("paused: Harbour");
  });

  test("one that leaves goes quiet and the rest play on", () => {
    const h = home();
    h.ask("media_play", "living");
    h.link("living", "kitchen", "bedroom");
    h.ask("unjoin", "kitchen");
    expect([h.group("kitchen"), h.plays("kitchen")]).toEqual(["kitchen", "idle"]);
    expect([h.group("living"), h.plays("living")]).toEqual([
      "living + bedroom",
      "playing: Night Drive",
    ]);
    expect(h.group("bedroom")).toBe("living + bedroom");
  });

  test("the rest play on when their leader leaves", () => {
    const h = home();
    h.ask("media_play", "living");
    h.link("living", "kitchen", "bedroom");
    h.ask("unjoin", "living");
    expect([h.group("living"), h.plays("living")]).toEqual(["living", "paused: Night Drive"]);
    for (const key of ["kitchen", "bedroom"])
      expect([h.group(key), h.plays(key)]).toEqual(["kitchen + bedroom", "playing: Night Drive"]);
  });

  test("one taken into another group leaves the one it was in", () => {
    const h = home();
    h.link("living", "kitchen");
    h.link("bedroom", "kitchen");
    expect(["living", "bedroom", "kitchen"].map(h.group)).toEqual([
      "living",
      "bedroom + kitchen",
      "bedroom + kitchen",
    ]);
  });

  test("one that follows leaves its group before it takes others in", () => {
    const h = home();
    h.link("living", "kitchen", "bedroom");
    h.link("kitchen", "bedroom");
    expect(["living", "kitchen", "bedroom"].map(h.group)).toEqual([
      "living",
      "kitchen + bedroom",
      "kitchen + bedroom",
    ]);
  });
});
