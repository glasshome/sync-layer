import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createRoot, createSignal, flush } from "solid-js";
import type { HaLink } from "../core/store";
import { setPrivilegedConn } from "../core/privileged-conn";
import { settle } from "../home-assistant/ha-wire";
import { useHistory } from "./history-hook";
import { installDataSource } from "../core/data-source";
import { homeAssistantSource } from "../home-assistant/source";
installDataSource(homeAssistantSource);

const ID = "sensor.energy";
const START = new Date(Date.parse("2026-11-20T00:00:00Z"));

interface Ask {
  message: Record<string, unknown>;
  answer: (buckets: Record<string, unknown>[]) => void;
  fail: (error: Error) => void;
}

function fakeHome(): { conn: HaLink; asks: Ask[] } {
  const asks: Ask[] = [];
  const conn: HaLink = {
    sendMessagePromise<T>(message: unknown): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        asks.push({
          message: message as Record<string, unknown>,
          answer: (buckets) => resolve({ [ID]: buckets } as T),
          fail: reject,
        });
      });
    },
    subscribeMessage: () => Promise.resolve(async () => {}),
    subscribeEvents: () => Promise.resolve(() => {}),
  };
  return { conn, asks };
}

const bucket = (hour: number, sum: number) => ({
  start: Date.parse("2026-11-20T00:00:00Z") + hour * 3_600_000,
  end: Date.parse("2026-11-20T00:00:00Z") + (hour + 1) * 3_600_000,
  sum,
});

let home: ReturnType<typeof fakeHome>;
let dispose: (() => void) | undefined;

beforeEach(() => {
  home = fakeHome();
  setPrivilegedConn(home.conn);
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  setPrivilegedConn(null);
});

function mount(period: () => "hour" | "day") {
  return createRoot((d) => {
    dispose = d;
    return useHistory(
      () => ID,
      () => ({ startTime: START, every: period() }),
    );
  });
}

describe("useHistory with every", () => {
  test("loads, then holds the buckets Home Assistant sent", async () => {
    const stats = mount(() => "hour");
    flush();

    expect(stats.loading).toBe(true);
    expect(stats()).toBeUndefined();

    home.asks[0]?.answer([bucket(0, 1.5), bucket(1, 2)]);
    await settle();
    flush();

    expect(stats.loading).toBe(false);
    expect(stats()?.map((b) => b.sum)).toEqual([1.5, 2]);
  });

  test("asks again when its options change, keeping the last buckets until the answer", async () => {
    const [period, setPeriod] = createSignal<"hour" | "day">("hour");
    const stats = mount(period);
    flush();
    home.asks[0]?.answer([bucket(0, 1)]);
    await settle();
    flush();

    setPeriod("day");
    flush();

    expect(home.asks[1]?.message.period).toBe("day");
    expect(stats.loading).toBe(true);
    expect(stats.latest?.map((b) => b.sum)).toEqual([1]);

    home.asks[1]?.answer([bucket(0, 24)]);
    await settle();
    flush();

    expect(stats()?.map((b) => b.sum)).toEqual([24]);
  });

  test("an answer to a question no longer asked is dropped", async () => {
    const [period, setPeriod] = createSignal<"hour" | "day">("hour");
    const stats = mount(period);
    flush();
    setPeriod("day");
    flush();

    home.asks[1]?.answer([bucket(0, 24)]);
    home.asks[0]?.answer([bucket(0, 1)]);
    await settle();
    flush();

    expect(stats()?.map((b) => b.sum)).toEqual([24]);
  });

  test("names its fetch state the way a Solid 1 resource did", async () => {
    const [period, setPeriod] = createSignal<"hour" | "day">("hour");
    const stats = mount(period);
    flush();
    expect(stats.state).toBe("pending");

    home.asks[0]?.answer([bucket(0, 1)]);
    await settle();
    flush();
    expect(stats.state).toBe("ready");

    setPeriod("day");
    flush();
    expect(stats.state).toBe("refreshing");

    home.asks[1]?.fail(new Error("recorder down"));
    await settle();
    flush();
    expect(stats.state).toBe("errored");
  });

  test("a failed fetch reads as the error, and the next answer clears it", async () => {
    const [period, setPeriod] = createSignal<"hour" | "day">("hour");
    const stats = mount(period);
    flush();
    home.asks[0]?.fail(new Error("recorder down"));
    await settle();
    flush();

    expect(stats.loading).toBe(false);
    expect(stats.error).toEqual({ kind: "failed" });
    expect(() => stats()).toThrow("recorder down");

    setPeriod("day");
    flush();
    home.asks[1]?.answer([bucket(0, 3)]);
    await settle();
    flush();

    expect(stats.error).toBeNull();
    expect(stats()?.map((b) => b.sum)).toEqual([3]);
  });

  test("an external statistic id is refused with no source call", async () => {
    const ext = createRoot((d) => {
      dispose = d;
      return useHistory(() => "sensor:external_stat", { startTime: START, every: "hour" });
    });
    flush();
    await settle();
    flush();

    expect(ext.state).toBe("errored");
    expect(ext.error).toEqual({ kind: "refused" });
    expect(home.asks).toEqual([]);
  });

  test("refresh asks again quietly and swaps the buckets in when the answer lands", async () => {
    const stats = mount(() => "hour");
    flush();
    home.asks[0]?.answer([bucket(0, 1)]);
    await settle();
    flush();

    stats.refresh();
    flush();

    expect(home.asks).toHaveLength(2);
    expect(home.asks[1]?.message.period).toBe("hour");
    expect(stats.loading).toBe(false);
    expect(stats.state).toBe("ready");
    expect(stats()?.map((b) => b.sum)).toEqual([1]);

    home.asks[1]?.answer([bucket(0, 5)]);
    await settle();
    flush();

    expect(stats()?.map((b) => b.sum)).toEqual([5]);
  });

  test("refresh reads the options again, so a window counted from now moves with it", async () => {
    let start = START;
    const stats = createRoot((d) => {
      dispose = d;
      return useHistory(
        () => ID,
        () => ({ startTime: start, every: "day" as const }),
      );
    });
    flush();
    home.asks[0]?.answer([bucket(0, 1)]);
    await settle();
    flush();

    start = new Date(Date.parse("2026-11-21T00:00:00Z"));
    stats.refresh();
    flush();

    expect(home.asks[1]?.message.start_time).toBe("2026-11-21T00:00:00.000Z");
  });
});
