import { afterEach, describe, expect, test } from "bun:test";
import { createManualClock, systemClock } from "@glasshome/widget-contract/clock";
import { fetchForecast } from "../weather/fetch";
import type { WeatherForecast } from "../weather/types";
import { dataSource, installDataSource } from "./data-source";

const restores: Array<() => void> = [];
const install = (...args: Parameters<typeof installDataSource>) => {
  const restore = installDataSource(...args);
  restores.push(restore);
  return restore;
};

afterEach(() => {
  while (restores.length) restores.pop()?.();
});

describe("data source", () => {
  test("an installed source answers and its restore puts the previous one back", async () => {
    const restore = installDataSource({
      forecast: async () => [{ datetime: "2026-12-04T00:00:00Z" } as WeatherForecast],
    });
    expect(await fetchForecast("weather.home", "daily")).toHaveLength(1);
    restore();
    await expect(fetchForecast("weather.home", "daily")).rejects.toMatchObject({
      kind: "no_source",
    });
  });

  test("before any install every member refuses with no_source and tracks return no-ops", async () => {
    const source = dataSource();
    const refusals = [
      source.history({ startTime: new Date(0) }),
      source.statistics(["sensor.x"], { startTime: new Date(0), period: "hour" }),
      source.forecast("weather.home", "daily"),
      source.trackHistory("sensor.x", { startTime: new Date(0) }),
      source.callService("light", "turn_on"),
      source.stream("camera.door", "hls"),
    ];
    for (const refusal of refusals)
      await expect(refusal).rejects.toMatchObject({ kind: "no_source" });
    expect(source.trackForecast("weather.home", "daily")()).toBeUndefined();
    expect(source.trackCalendar("calendar.home")()).toBeUndefined();
    expect(source.untrackHistory("sensor.x")).toBeUndefined();
    expect(source.clock).toBe(systemClock);
  });

  test("an installed source lays over the one in place and carries its own clock", async () => {
    const clock = createManualClock(5_000);
    install({ forecast: async () => [] });
    install({ clock });
    expect(dataSource().clock.now()).toBe(5_000);
    expect(await dataSource().forecast("weather.home", "daily")).toEqual([]);
  });

  test("a restore removes its own layer whatever the order", async () => {
    const first = installDataSource({ forecast: async () => [] });
    const second = installDataSource({ stream: async () => "second" });
    first();
    expect(await dataSource().stream("camera.door", "hls")).toBe("second");
    await expect(dataSource().forecast("weather.home", "daily")).rejects.toMatchObject({
      kind: "no_source",
    });
    second();
    await expect(dataSource().stream("camera.door", "hls")).rejects.toMatchObject({
      kind: "no_source",
    });
  });
});
