import { createManualClock } from "@glasshome/widget-contract/clock";
import { afterEach, expect, test } from "bun:test";
import { dataSource, installDataSource } from "../core/data-source";
import { fetchStatisticsDuringPeriod } from "../history/statistics";
import { fetchForecast } from "../weather/fetch";
import { loadDemoHouse, unloadDemoData } from "./demo-provider";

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
