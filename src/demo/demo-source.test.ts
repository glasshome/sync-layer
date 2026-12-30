import { createManualClock } from "@glasshome/widget-contract/clock";
import { afterEach, expect, test } from "bun:test";
import { flush } from "solid-js";
import { setState } from "../core/store";
import { dataSource, installDataSource } from "../core/data-source";
import { fetchStatisticsDuringPeriod } from "../history/statistics";
import { fetchForecast } from "../weather/fetch";
import { loadDemoHouse, unloadDemoData } from "./demo-provider";

type Row = Record<string, unknown>;

const PINNED = { clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } } as const;

afterEach(() => unloadDemoData());

test("a loaded demo answers history, statistics, forecasts and streams; unloading puts the host's source back", async () => {
  const restore = installDataSource({ stream: async () => "https://ha.local/stream.m3u8" });
  const time = createManualClock(Date.parse("2026-06-21T12:00:00Z"));
  await loadDemoHouse({ ...PINNED, time });

  expect(dataSource().clock).toBe(time);
  expect(await dataSource().stream("camera.front_door", "hls")).toContain("front-door");
  expect(await dataSource().stream("camera.front_door", "mjpeg")).toBeNull();
  expect((await fetchForecast("weather.home", "daily")).length).toBeGreaterThan(0);
  const stats = await fetchStatisticsDuringPeriod(["sensor.solar_power"], {
    startTime: new Date(Date.parse("2026-06-21T00:00:00Z")),
    endTime: new Date(Date.parse("2026-06-21T12:00:00Z")),
    period: "hour",
  });
  expect(stats["sensor.solar_power"]?.length).toBeGreaterThan(0);

  unloadDemoData();
  expect(await dataSource().stream("camera.front_door", "hls")).toBe(
    "https://ha.local/stream.m3u8",
  );
  restore();
});

test("statistics stop at the last hour that ended, as a home's recorder does", async () => {
  const time = createManualClock(Date.parse("2026-06-21T12:20:00Z"));
  await loadDemoHouse({ ...PINNED, time });
  const ask = async (id: string, period: "hour" | "day", endTime?: Date) => {
    const startTime = new Date("2026-06-21T00:00:00Z");
    return (await fetchStatisticsDuringPeriod([id], { startTime, endTime, period }))[id] ?? [];
  };
  const added = (buckets: { change?: number }[]) =>
    buckets.reduce((sum, bucket) => sum + (bucket.change ?? 0), 0);

  const hours = await ask("sensor.home_power", "hour");
  expect(hours).toHaveLength(12);
  expect(await ask("sensor.home_power", "hour", new Date("2026-06-22T00:00:00Z"))).toEqual(hours);
  const today = await ask("sensor.home_power", "day");
  expect(today).toHaveLength(1);
  expect(added(today)).toBeCloseTo(added(hours), 6);
  expect(await ask("sensor.temperature_living", "hour")).toHaveLength(12);
});

async function expectDays(entityId: string): Promise<void> {
  const days = await fetchForecast(entityId, "daily");
  expect(days.length).toBeGreaterThan(0);
  for (const day of days) {
    expect(day.temp_low).toBeNumber();
    expect(day).not.toHaveProperty("templow");
  }
}

async function expectHours(entityId: string): Promise<void> {
  const hours = await fetchForecast(entityId, "hourly");
  expect(hours).toHaveLength(24);
  for (const hour of hours) {
    expect(hour.temperature).toBeFinite();
    expect(hour.precipitation_probability).toBeNumber();
  }
}

test("the demo's days carry a low under the name a home serves", async () => {
  await loadDemoHouse(PINNED);
  await expectDays("weather.home");
});

test("every demo hour keeps a finite temperature", async () => {
  await loadDemoHouse(PINNED);
  await expectHours("weather.home");
});

test("a demo entity with its own forecast keeps the same rules", async () => {
  await loadDemoHouse(PINNED);
  await expectDays("weather.demo_rainy");
  await expectHours("weather.demo_rainy");
});

test("a demo day whose rain chance is null takes its condition's", async () => {
  await loadDemoHouse(PINNED);
  setState((draft) => {
    const forecast = draft.entities["weather.demo_rainy"]?.attributes?.forecast as Row[];
    for (const row of forecast) row.precipitation_probability = null;
  });
  flush();
  for (const day of await fetchForecast("weather.demo_rainy", "daily"))
    expect(day.precipitation_probability).toBeNumber();
});
