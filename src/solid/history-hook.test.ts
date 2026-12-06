import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createManualClock } from "@glasshome/widget-contract/clock";
import { createRoot, flush } from "solid-js";
import { type DataSource, installDataSource } from "../core/data-source";
import { resetStore } from "../core/store";
import { settle } from "../testing/ha-wire";
import { isHistoryTracked, trackHistoryLocally, untrackHistoryLocally } from "../history/query";
import type { EntityHistoryState } from "../history/types";
import { useHistory } from "./history-hook";

const DAY_START = new Date("2026-12-03T00:00:00Z");
const HOUR_START = new Date("2026-12-03T23:00:00Z");
const ENERGY_START = new Date("2026-12-03T00:00:00Z");

const hourly = (): EntityHistoryState[] =>
  Array.from({ length: 25 }, (_, i) => ({
    s: String(i),
    a: {},
    lu: DAY_START.getTime() / 1000 + i * 3600,
  }));

let trackCalls: { entityId: string; startTime: string }[];
let statisticsCalls: { ids: string[]; period: string; startTime: string }[];
let inflight: Promise<unknown>[];
let uninstall: (() => void)[];
let dispose: (() => void) | undefined;

function install(source: Partial<DataSource> = {}) {
  uninstall.push(
    installDataSource({
      history: async (options) => {
        trackCalls.push({
          entityId: options.entityIds?.[0] ?? "",
          startTime: options.startTime.toISOString(),
        });
        return { [options.entityIds?.[0] ?? ""]: hourly() };
      },
      statistics: async (ids, options) => {
        statisticsCalls.push({
          ids,
          period: options.period,
          startTime: options.startTime.toISOString(),
        });
        return {
          [ids[0] ?? ""]: [
            { start: ENERGY_START.getTime(), end: ENERGY_START.getTime() + 1, sum: 1 },
          ],
        };
      },
      trackHistory: (id, options) => {
        const ready = trackHistoryLocally(id, options);
        inflight.push(ready);
        return ready;
      },
      untrackHistory: untrackHistoryLocally,
      ...source,
    }),
  );
}

async function settled() {
  flush();
  await Promise.all(inflight);
  await settle();
  flush();
}

function mounted<T>(read: () => T): T {
  return createRoot((d) => {
    dispose = d;
    return read();
  });
}

beforeEach(() => {
  trackCalls = [];
  statisticsCalls = [];
  inflight = [];
  uninstall = [];
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  for (const remove of uninstall.reverse()) remove();
  while (isHistoryTracked("sensor.power")) untrackHistoryLocally("sensor.power");
  resetStore();
});

describe("useHistory", () => {
  test("a mounted reader tracks and slices to its own window", async () => {
    install();
    const [day, hour] = mounted(() => [
      useHistory(() => "sensor.power", { startTime: DAY_START }),
      useHistory(() => "sensor.power", { startTime: HOUR_START }),
    ]);
    await settled();
    expect(trackCalls).toEqual([
      { entityId: "sensor.power", startTime: "2026-12-03T00:00:00.000Z" },
    ]);
    const view = hour();
    expect(view?.timeline.length).toBe(2);
    expect(view?.timeline.every((p) => p.timestamp >= HOUR_START.getTime() / 1000)).toBe(true);
    expect(view).not.toHaveProperty("entityHistory");
    expect(day()?.timeline.length).toBe(25);
    expect(day()?.window.startTime.toISOString()).toBe("2026-12-03T00:00:00.000Z");
    expect(day()?.window.endTime).toBeNull();
    expect(day()?.loading).toBe(false);
    expect(day()?.error).toBeNull();
  });

  test("a later reader reaching further back widens the held window", async () => {
    install();
    mounted(() => useHistory(() => "sensor.power", { startTime: HOUR_START }));
    await settled();
    const early = createRoot((d) => {
      const read = useHistory(() => "sensor.power", { startTime: DAY_START });
      return { read, d };
    });
    await settled();
    expect(trackCalls.map((c) => c.startTime)).toEqual([
      "2026-12-03T23:00:00.000Z",
      "2026-12-03T00:00:00.000Z",
    ]);
    expect(early.read()?.timeline.length).toBe(25);
    early.d();
  });

  test("disposing the last reader untracks", async () => {
    install();
    mounted(() => useHistory(() => "sensor.power", { startTime: DAY_START }));
    await settled();
    expect(isHistoryTracked("sensor.power")).toBe(true);
    dispose?.();
    dispose = undefined;
    expect(isHistoryTracked("sensor.power")).toBe(false);
  });

  test("an empty target tracks nothing", async () => {
    install();
    const view = mounted(() => useHistory(() => [], { startTime: DAY_START }));
    await settled();
    expect(view()).toBeUndefined();
    expect(trackCalls).toEqual([]);
  });

  test("a refused tracker shows as an error state", async () => {
    install({
      trackHistory: async () => {
        throw Object.assign(new Error("refused"), { kind: "refused" });
      },
    });
    const view = mounted(() => useHistory(() => "sensor.x", { startTime: DAY_START }));
    await settled();
    expect(view()?.error).toEqual({ kind: "refused" });
    expect(view()?.loading).toBe(false);
  });

  test("a failed fetch lands as a kind", async () => {
    install({
      history: async () => {
        throw new Error("socket closed");
      },
    });
    const view = mounted(() => useHistory(() => "sensor.power", { startTime: DAY_START }));
    await settled();
    expect(view()?.error).toEqual({ kind: "failed" });
    expect(view()?.timeline).toEqual([]);
  });

  test("no window reads the last 24 hours on the source's clock", async () => {
    install({ clock: createManualClock(Date.parse("2026-12-04T12:00:00Z")) });
    const recent = mounted(() => useHistory(() => "sensor.power"));
    await settled();
    expect(recent()?.window.startTime.toISOString()).toBe("2026-12-03T12:00:00.000Z");
    expect(trackCalls[0]?.startTime).toBe("2026-12-03T12:00:00.000Z");
  });

  test("every returns the statistics buckets for the same entity", async () => {
    install();
    const buckets = mounted(() =>
      useHistory(() => "sensor.energy", { startTime: ENERGY_START, every: "hour" }),
    );
    await settled();
    expect(statisticsCalls).toEqual([
      { ids: ["sensor.energy"], period: "hour", startTime: "2026-12-03T00:00:00.000Z" },
    ]);
    expect(buckets.state).toBe("ready");
    expect(trackCalls).toEqual([]);
  });

  test("a failed statistics fetch shows a kind (R-70)", async () => {
    install({
      statistics: async () => {
        throw new Error("socket closed");
      },
    });
    const buckets = mounted(() =>
      useHistory(() => "sensor.energy", { startTime: ENERGY_START, every: "hour" }),
    );
    await settled();
    expect(buckets.error).toEqual({ kind: "failed" });
  });
});
