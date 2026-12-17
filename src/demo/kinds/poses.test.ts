import { describe, expect, test } from "bun:test";
import { worldFor } from "../world/world";
import { KINDS } from "./index";
import { POSES, poseWords } from "./poses";
import type { DeviceSpec, KindName, Projection } from "./types";

const T = Date.parse("2026-06-21T23:00:00Z");
const ctx = { nowMs: T, world: worldFor("UTC", 1, T), noise: () => 0.5 };

function spec(kind: KindName, params: Record<string, unknown> = {}): DeviceSpec {
  return { key: "k", kind, name: "K", areaId: null, manufacturer: "x", model: "y", params };
}

function rested(device: DeviceSpec, word: string): Projection {
  const kind = KINDS[device.kind];
  const pose = POSES[device.kind];
  if (!pose) throw new Error(`no pose for ${device.kind}`);
  const state = pose.rest(kind.apply(undefined, { type: "init" }, device, ctx), word, device, ctx);
  const primary = kind.entities(device).find((e) => e.primary)?.entityId ?? "";
  const projection = kind.project(state, device, ctx)[primary];
  if (!projection) throw new Error(`no projection for ${primary}`);
  return projection;
}

describe("poses", () => {
  test("a traveling cover rests open at 100", () => {
    const blinds = rested(spec("cover", { position: true }), "open");
    expect(blinds.state).toBe("open");
    expect(blinds.attributes.current_position).toBe(100);
  });

  test("a traveling cover posed open, then closed, rests closed at 0", () => {
    const device = spec("cover", { position: true });
    const pose = POSES.cover;
    if (!pose) throw new Error("no cover pose");
    const open = pose.rest(
      KINDS.cover.apply(undefined, { type: "init" }, device, ctx),
      "open",
      device,
      ctx,
    );
    const closed = pose.rest(open, "closed", device, ctx);
    const blinds = Object.values(KINDS.cover.project(closed, device, ctx))[0];
    expect(blinds?.state).toBe("closed");
    expect(blinds?.attributes.current_position).toBe(0);
  });

  test("a positionless cover rests open", () => {
    expect(rested(spec("cover", { position: false }), "open").state).toBe("open");
  });

  test("a light rests on at its default brightness", () => {
    const lamp = rested(spec("light", { dimmable: true }), "on");
    expect(lamp.state).toBe("on");
    expect(lamp.attributes.brightness).toBe(255);
  });

  test("a lock rests unlocked and a media player rests playing", () => {
    expect(rested(spec("lock"), "unlocked").state).toBe("unlocked");
    expect(
      rested(spec("media_player", { tracks: [{ title: "a", artist: "b" }] }), "playing").state,
    ).toBe("playing");
  });

  test("a climate takes only the modes the device has", () => {
    const device = spec("climate", { modes: ["off", "heat"] });
    expect(poseWords(device)).toEqual(["off", "heat"]);
    expect(rested(device, "off").state).toBe("off");
  });

  test("a climate without modes takes the kind's default modes", () => {
    expect(poseWords(spec("climate"))).toEqual(["off", "heat", "cool", "auto"]);
  });

  test("a sensor kind takes no words", () => {
    expect(poseWords(spec("sensor"))).toEqual([]);
    expect(poseWords(spec("button"))).toEqual([]);
  });
});
