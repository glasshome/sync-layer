import { afterEach, beforeEach, describe, expect, expectTypeOf, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import { installDataSource } from "../core/data-source";
import { useForecast } from "../solid/hooks";
import { setPrivilegedConn } from "../core/privileged-conn";
import { resetStore, state } from "../core/store";
import { homeAssistantSource } from "../home-assistant/source";
import { forceResubscribeForecasts, resetForecastTracking, trackForecast } from "./track";
import type { HassForecast } from "@glasshome/ha-types";
import type { Condition } from "@glasshome/widget-contract";
import type { WeatherForecast } from "./types";

interface Sub {
  message: Record<string, unknown>;
  push: (payload: { forecast: HassForecast[] | null }) => void;
  unsubbed: boolean;
}

function makeFakeConn(opts?: { rejectSubscribe?: boolean }) {
  const subs: Sub[] = [];
  return {
    subs,
    sendMessagePromise<T>(): Promise<T> {
      return Promise.reject(new Error("unused"));
    },
    subscribeEvents(): Promise<() => void> {
      return Promise.resolve(() => {});
    },
    subscribeMessage<T>(callback: (m: T) => void, message: unknown) {
      if (opts?.rejectSubscribe) return Promise.reject(new Error("boom"));
      const sub: Sub = {
        message: message as Record<string, unknown>,
        push: callback as Sub["push"],
        unsubbed: false,
      };
      subs.push(sub);
      return Promise.resolve(async () => {
        sub.unsubbed = true;
      });
    },
  };
}

const W = "weather.home";
async function settle(): Promise<void> {
  for (let i = 0; i < 50; i++) await null;
}

beforeEach(() => {
  resetForecastTracking();
  resetStore();
  setPrivilegedConn(null);
});
afterEach(() => resetForecastTracking());

describe("trackForecast", () => {
  test("trackers of one entity and type share one subscription", async () => {
    const conn = makeFakeConn();
    setPrivilegedConn(conn);
    const a = trackForecast(W, "hourly");
    const b = trackForecast(W, "hourly");
    await settle();
    expect(conn.subs.length).toBe(1);
    expect(conn.subs[0]?.message).toEqual({
      type: "weather/subscribe_forecast",
      entity_id: W,
      forecast_type: "hourly",
    });
    a();
    b();
  });

  test("every push replaces the stored forecast", async () => {
    const conn = makeFakeConn();
    setPrivilegedConn(conn);
    trackForecast(W, "daily");
    await settle();
    conn.subs[0]?.push({ forecast: [{ datetime: "2026-09-23", temperature: 20 }] });
    flush();
    expect(state.forecasts[W]?.forecasts.daily?.[0]?.temperature).toBe(20);
    conn.subs[0]?.push({ forecast: [{ datetime: "2026-09-24", temperature: 12 }] });
    flush();
    expect(state.forecasts[W]?.forecasts.daily?.[0]?.temperature).toBe(12);
  });

  test("tracking while disconnected subscribes on connect", async () => {
    trackForecast(W, "hourly");
    await settle();
    const conn = makeFakeConn();
    setPrivilegedConn(conn);
    await forceResubscribeForecasts();
    expect(conn.subs.length).toBe(1);
  });
});

describe("useForecast", () => {
  test("a mounted reader tracks the named types and releases them on dispose", () => {
    const tracked: string[] = [];
    const released: string[] = [];
    const uninstall = installDataSource({
      trackForecast: (entityId, type) => {
        tracked.push(`${entityId}:${type}`);
        return () => void released.push(`${entityId}:${type}`);
      },
    });
    const dispose = createRoot((d) => {
      useForecast(() => "weather.home", ["daily"]);
      return d;
    });
    flush();
    expect(tracked).toEqual(["weather.home:daily"]);
    expect(released).toEqual([]);
    dispose();
    expect(released).toEqual(["weather.home:daily"]);
    uninstall();
  });

  test("an empty ref tracks nothing", () => {
    const tracked: string[] = [];
    const uninstall = installDataSource({
      trackForecast: (entityId, type) => {
        tracked.push(`${entityId}:${type}`);
        return () => {};
      },
    });
    const dispose = createRoot((d) => {
      useForecast(() => [], ["daily"]);
      return d;
    });
    flush();
    expect(tracked).toEqual([]);
    dispose();
    uninstall();
  });

  test("a failed forecast subscription stores a kind (R-70)", async () => {
    setPrivilegedConn(makeFakeConn({ rejectSubscribe: true }));
    const untrack = trackForecast(W, "daily");
    await settle();
    flush();
    expect(state.forecasts[W]?.errors.daily).toEqual({ kind: "failed" });
    untrack();
  });

  test("a pushed forecast keeps its listed keys and reads an unknown condition as absent", async () => {
    const conn = makeFakeConn();
    setPrivilegedConn(conn);
    const untrack = trackForecast(W, "daily");
    await settle();
    conn.subs[0]?.push({
      forecast: [
        { datetime: "d1", temperature: 4, condition: "rainy", native_temperature: 5 },
        { datetime: "d2", condition: "volcanic" },
      ] as unknown as HassForecast[],
    });
    flush();
    expect(state.forecasts[W]?.forecasts.daily).toEqual([
      { datetime: "d1", temperature: 4, condition: "rainy" },
      { datetime: "d2" },
    ]);
    untrack();
  });

  test("a forecast is closed and types its condition", () => {
    const forecast: WeatherForecast = { datetime: "2026-12-06T00:00:00Z" };
    // @ts-expect-error unknown forecast key
    void forecast.native_temperature;
    expectTypeOf<WeatherForecast["condition"]>().toEqualTypeOf<Condition | undefined>();
  });
});

describe("a home whose weather offers day and night halves only", () => {
  const halves: HassForecast[] = [
    { datetime: "2026-12-23T06:00:00-05:00", temperature: 9, is_daytime: true },
    { datetime: "2026-12-23T18:00:00-05:00", temperature: 2, is_daytime: false },
  ];
  const days = [{ datetime: "2026-12-23T06:00:00-05:00", temperature: 9, temp_low: 2 }];

  function halvesOnlyConn() {
    const conn = makeFakeConn();
    return {
      ...conn,
      subscribeMessage<T>(callback: (m: T) => void, message: unknown) {
        const { forecast_type } = message as { forecast_type: string };
        if (forecast_type === "daily") return Promise.reject(new Error("not supported"));
        return conn.subscribeMessage(callback, message);
      },
    };
  }

  test("a tracked daily forecast is built from the halves", async () => {
    const conn = halvesOnlyConn();
    setPrivilegedConn(conn);
    const untrack = trackForecast(W, "daily");
    await settle();
    expect(conn.subs.map((s) => s.message.forecast_type)).toEqual(["twice_daily"]);
    conn.subs[0]?.push({ forecast: halves });
    flush();
    expect(state.forecasts[W]?.forecasts).toEqual({ daily: days });
    expect(state.forecasts[W]?.errors.daily).toBeNull();
    untrack();
  });

  test("a fetched daily forecast is built from the halves and its subscription closed", async () => {
    const conn = halvesOnlyConn();
    setPrivilegedConn(conn);
    const answer = homeAssistantSource.forecast(W, "daily");
    await settle();
    conn.subs[0]?.push({ forecast: halves });
    expect(await answer).toEqual(days);
    expect(conn.subs[0]?.unsubbed).toBe(true);
  });

  test("an hourly forecast that is refused stays refused", async () => {
    setPrivilegedConn(makeFakeConn({ rejectSubscribe: true }));
    await expect(homeAssistantSource.forecast(W, "hourly")).rejects.toThrow("boom");
  });
});

test("a fetched forecast that answers before its subscription settles still closes it", async () => {
  const conn = makeFakeConn();
  setPrivilegedConn({
    ...conn,
    subscribeMessage<T>(callback: (m: T) => void, message: unknown) {
      const subscribed = conn.subscribeMessage(callback, message);
      conn.subs[0]?.push({ forecast: [] });
      return subscribed;
    },
  });
  expect(await homeAssistantSource.forecast(W, "hourly")).toEqual([]);
  await settle();
  expect(conn.subs[0]?.unsubbed).toBe(true);
});
