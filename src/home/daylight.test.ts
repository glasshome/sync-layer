import { describe, expect, test } from "bun:test";
import { daylightFrom } from "./daylight";

const at = (hour: number) => new Date(2026, 5, 15, hour, 30);

describe("daylightFrom with the sun", () => {
  test("above the horizon is day", () => {
    expect(daylightFrom({ state: "above_horizon", elevation: 30 }, at(3)).phase).toBe("day");
  });
  test("just below the horizon while setting is dusk", () => {
    expect(
      daylightFrom({ state: "below_horizon", elevation: -3, rising: false }, at(12)).phase,
    ).toBe("dusk");
  });
  test("just below the horizon while rising is dawn", () => {
    expect(
      daylightFrom({ state: "below_horizon", elevation: -3, rising: true }, at(12)).phase,
    ).toBe("dawn");
  });
  test("past civil twilight is night and carries nothing else", () => {
    expect(daylightFrom({ state: "below_horizon", elevation: -12 }, at(12))).toEqual({
      phase: "night",
    });
  });
  test("below the horizon with no elevation is night", () => {
    expect(daylightFrom({ state: "below_horizon" }, at(12)).phase).toBe("night");
  });
  test("an unavailable sun falls back to the clock", () => {
    expect(daylightFrom({ state: "unavailable" }, at(23)).phase).toBe("night");
  });
});

describe("daylightFrom without the sun", () => {
  test("evening and early morning are night", () => {
    expect(daylightFrom(undefined, at(20)).phase).toBe("night");
    expect(daylightFrom(undefined, at(6)).phase).toBe("night");
  });
  test("daytime hours are day", () => {
    expect(daylightFrom(undefined, at(7)).phase).toBe("day");
    expect(daylightFrom(undefined, at(19)).phase).toBe("day");
  });
  test("runs its progress on the clock, 07:00 to 20:00 by day", () => {
    const sharp = (hour: number) => new Date(2026, 5, 15, hour, 0);
    expect(daylightFrom(undefined, sharp(7))).toEqual({ phase: "day", progress: 0 });
    expect(daylightFrom(undefined, sharp(20))).toEqual({ phase: "night", progress: 0 });
    expect(daylightFrom(undefined, at(13)).progress).toBeCloseTo(0.5, 5);
  });
});

describe("daylightFrom progress", () => {
  const iso = (h: number, m = 0, day = 15) => new Date(2026, 5, day, h, m).toISOString();
  test("runs from sunrise to sunset while the sun is up", () => {
    const sun = {
      state: "above_horizon",
      elevation: 40,
      nextRising: iso(5, 0, 16),
      nextSetting: iso(21, 0),
    };
    expect(daylightFrom(sun, new Date(2026, 5, 15, 13, 0)).progress).toBeCloseTo(0.5, 2);
  });
  test("runs from sunset to sunrise overnight", () => {
    const sun = {
      state: "below_horizon",
      elevation: -20,
      nextRising: iso(5, 0, 16),
      nextSetting: iso(21, 0, 16),
    };
    expect(daylightFrom(sun, new Date(2026, 5, 16, 1, 0)).progress).toBeCloseTo(0.5, 2);
  });
  test("is undefined without the sun's times", () => {
    expect(
      daylightFrom({ state: "above_horizon", elevation: 30 }, at(12)).progress,
    ).toBeUndefined();
  });
});
