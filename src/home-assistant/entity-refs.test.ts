import { expect, test } from "bun:test";
import { namedEntities } from "./entity-refs";

const home = {
  hasEntity: (id: string) => id === "custom_thing.known",
  entitiesOfDevice: (id: string) => (id === "dev1" ? ["light.a", "lock.a"] : undefined),
};
const named = (data: Record<string, unknown>, call = { domain: "notify", service: "phone" }) =>
  namedEntities({ ...call, data }, home);

test("an id counts wherever it sits, in any case, once", () => {
  expect(
    named({
      a: ["LOCK.Front"],
      b: { "lock.front": { c: " light.x , lock.front" } },
      d: "custom_thing.known",
    }),
  ).toEqual({ entityIds: ["lock.front", "light.x", "custom_thing.known"], unresolved: false });
});

test("a played camera counts; file names, versions and prose do not", () => {
  expect(
    named({
      a: "media-source://camera/camera.yard",
      b: "/api/camera_proxy/camera.door",
      c: "/api/camera_proxy_stream/camera.gate",
    }).entityIds,
  ).toEqual(["camera.yard", "camera.door", "camera.gate"]);
  expect(
    named({
      a: "/local/camera.jpg",
      b: "media-source://tts/tts.voice?message=hello",
      c: "song.mp3",
      d: "1.5",
      e: "unknown_thing.x",
      f: "Lights on. All good",
    }),
  ).toEqual({ entityIds: [], unresolved: false });
});

test("a known device counts as its entities; an unknown one under a device key is unresolved", () => {
  expect(named({ x: { device_id: "dev1" } })).toEqual({
    entityIds: ["light.a", "lock.a"],
    unresolved: false,
  });
  expect(named({ x: { device_id: "dev9" } }).unresolved).toBe(true);
});

test("'all' and places are unresolved, a plain message saying all is not", () => {
  expect(named({ media_player_entity_id: "ALL" }).unresolved).toBe(true);
  expect(named({ x: { floor_id: ["up"] } }).unresolved).toBe(true);
  expect(named({ message: "all", x: { area_id: "" } }).unresolved).toBe(false);
});

test("ids under a top target key are the caller's; anything nested there is not", () => {
  expect(named({ entity_id: ["lock.a"], area_id: "hall" })).toEqual({
    entityIds: [],
    unresolved: false,
  });
  expect(named({ entity_id: [["lock.a"]] }).entityIds).toEqual(["lock.a"]);
});

test("a script called by its own name names itself; the script domain's own services do not", () => {
  expect(named({}, { domain: "Script", service: "Tidy" }).entityIds).toEqual(["script.tidy"]);
  expect(named({}, { domain: "script", service: "turn_on" }).entityIds).toEqual([]);
});
