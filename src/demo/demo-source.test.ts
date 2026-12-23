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
