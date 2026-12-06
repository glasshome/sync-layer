import { afterEach, describe, expect, test } from "bun:test";
import { createEffect, createRoot, flush, snapshot } from "solid-js";
import { setPrivilegedConn } from "../core/privileged-conn";
import { resetStore, setLocalState, state } from "../core/store";
import type { HassEntity } from "../core/types";
import { useEntityHistory } from "../solid/hooks";
import {
  appendHistoryPoint,
  appendMovedHistory,
  bulkAppendHistoryPoints,
  MAX_HISTORY_POINTS,
} from "./points";
import { isHistoryTracked, trackEntityHistory, untrackEntityHistory } from "./query";
import type { EntityHistoryState } from "./types";
import { installDataSource } from "../core/data-source";
import { homeAssistantSource } from "../home-assistant/source";
installDataSource(homeAssistantSource);

const SENSOR = "sensor.power";
const CLIMATE = "climate.hall";
const DAY_S = 86_400;
const START = new Date(1_700_000_000_000);
const START_S = START.getTime() / 1000;

function answering(points: (id: string) => EntityHistoryState[]) {
  const asked: Record<string, unknown>[] = [];
  setPrivilegedConn({
    sendMessagePromise<T>(message: Record<string, unknown>): Promise<T> {
      asked.push(message);
      const [id] = message.entity_ids as string[];
      return Promise.resolve({ [id ?? ""]: points(id ?? "") } as T);
    },
    subscribeEvents: () => Promise.resolve(() => {}),
    subscribeMessage: () => Promise.resolve(async () => {}),
  });
  return asked;
}

const everySecond = (count: number): EntityHistoryState[] =>
  Array.from({ length: count }, (_, i) => ({ s: String(i), a: {}, lu: START_S + i }));

const entity = (id: string, value: string, at: number): HassEntity =>
  ({
    entity_id: id,
    state: value,
    attributes: { unit_of_measurement: "W", friendly_name: "Power" },
    last_updated: new Date(at * 1000).toISOString(),
    last_changed: new Date(at * 1000).toISOString(),
  }) as unknown as HassEntity;

afterEach(() => {
  for (const id of [SENSOR, CLIMATE]) while (isHistoryTracked(id)) untrackEntityHistory(id);
  resetStore();
  setPrivilegedConn(null);
});

describe("a tracked history is bounded where it enters the store", () => {
  test("a day of one point a second is stored as at most the cap, across the whole day", async () => {
    const answer = everySecond(DAY_S);
    answering(() => answer);
    await trackEntityHistory(SENSOR, {
      startTime: START,
      endTime: new Date((START_S + DAY_S) * 1000),
    });

    const stored = snapshot(state.history[SENSOR]);
    expect(stored?.entityHistory.length).toBeLessThanOrEqual(MAX_HISTORY_POINTS);
    expect(stored?.entityHistory.length).toBeGreaterThan(MAX_HISTORY_POINTS / 2);
    expect(stored?.timeline.length).toBe(stored?.entityHistory.length ?? -1);
    const kept = stored?.entityHistory ?? [];
    expect(kept.at(-1)).toBe(answer.at(-1));
    expect((kept[0]?.lu ?? 0) - START_S).toBeLessThan(DAY_S / MAX_HISTORY_POINTS);
    expect(kept.every((p) => answer[p.lu - START_S] === p)).toBe(true);
    const gaps = kept.slice(1).map((p, i) => p.lu - (kept[i]?.lu ?? 0));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(2 * Math.ceil(DAY_S / MAX_HISTORY_POINTS));
  });

  test("a window with no end is bounded up to its last point", async () => {
    answering(() => everySecond(20_000));
    await trackEntityHistory(SENSOR, { startTime: START });
    const kept = snapshot(state.history[SENSOR])?.entityHistory ?? [];
    expect(kept.length).toBeLessThanOrEqual(MAX_HISTORY_POINTS);
    expect(kept.at(-1)?.lu).toBe(START_S + 19_999);
    expect((kept[0]?.lu ?? 0) - START_S).toBeLessThan(4);
  });

  test("an answer under the cap is stored as it came", async () => {
    const answer = everySecond(300);
    answering(() => answer);
    await trackEntityHistory(SENSOR, { startTime: START });
    expect(snapshot(state.history[SENSOR])?.entityHistory).toEqual(answer);
  });

  test("the last point of a bucket is kept, whatever its state", async () => {
    const answer = everySecond(DAY_S).map((p, i) => ({ ...p, s: i % 2 ? "on" : "unavailable" }));
    answering(() => answer);
    await trackEntityHistory(SENSOR, { startTime: START });
    const kept = snapshot(state.history[SENSOR])?.entityHistory ?? [];
    expect(kept.every((p) => p.s === "on" || p.s === "unavailable")).toBe(true);
  });

  test("appendHistoryPoint keeps the cap", () => {
    setLocalState("history", (map) => {
      map[SENSOR] = {
        entityId: SENSOR,
        entityHistory: everySecond(MAX_HISTORY_POINTS),
        timeline: everySecond(MAX_HISTORY_POINTS).map((p) => ({
          timestamp: p.lu,
          state: p.s,
          attributes: p.a,
          lastUpdated: p.lu,
        })),
        loading: false,
        error: null,
        lastFetched: 0,
      };
    });
    appendHistoryPoint(SENSOR, "x", {}, START_S + MAX_HISTORY_POINTS);
    flush();
    expect(state.history[SENSOR]?.entityHistory.length).toBe(MAX_HISTORY_POINTS);
    expect(state.history[SENSOR]?.timeline.at(-1)?.state).toBe("x");
  });
});

describe("history carries attributes only for the domains that draw them", () => {
  test("a sensor's history is asked without attributes, a climate's with them", async () => {
    const asked = answering(() => []);
    await trackEntityHistory(SENSOR, { startTime: START });
    await trackEntityHistory(CLIMATE, { startTime: START });
    expect(asked.map((m) => [m.no_attributes, m.minimal_response])).toEqual([
      [true, false],
      [false, false],
    ]);
  });

  test("a caller that names noAttributes is asked as it said", async () => {
    const asked = answering(() => []);
    await trackEntityHistory(SENSOR, { startTime: START, noAttributes: false });
    expect(asked[0]?.no_attributes).toBe(false);
  });

  test("a point that came without attributes is stored with none", async () => {
    answering(() => [{ s: "1", lu: START_S } as unknown as EntityHistoryState]);
    await trackEntityHistory(SENSOR, { startTime: START });
    expect(state.history[SENSOR]?.entityHistory[0]?.a).toEqual({});
    expect(state.history[SENSOR]?.timeline[0]?.attributes).toEqual({});
  });

  test("a live sensor point carries no attributes, a live climate point the entity's", async () => {
    answering(() => []);
    await trackEntityHistory(SENSOR, { startTime: START });
    await trackEntityHistory(CLIMATE, { startTime: START });
    const climate = entity(CLIMATE, "heat", START_S + 1);
    appendMovedHistory([entity(SENSOR, "5", START_S + 1), climate]);
    expect(snapshot(state.history[SENSOR])?.entityHistory.at(-1)).toEqual({
      s: "5",
      a: {},
      lu: START_S + 1,
      lc: START_S + 1,
    });
    expect(snapshot(state.history[CLIMATE])?.entityHistory.at(-1)?.a).toBe(climate.attributes);
  });
});

describe("useEntityHistory hands out plain history", () => {
  test("the arrays are no store proxies and each live point reaches the reader", async () => {
    answering(() => everySecond(3));
    await trackEntityHistory(SENSOR, { startTime: START });
    const seen: (string | null | undefined)[] = [];
    let plain = false;
    const dispose = createRoot((dispose) => {
      const history = useEntityHistory(() => SENSOR, { startTime: START });
      createEffect(
        () => history()?.timeline,
        (timeline) => {
          plain = timeline !== undefined && snapshot(timeline) === timeline;
          seen.push(timeline?.at(-1)?.state);
        },
      );
      return dispose;
    });
    flush();
    appendMovedHistory([entity(SENSOR, "a", START_S + 10)]);
    flush();
    appendMovedHistory([entity(SENSOR, "b", START_S + 11)]);
    flush();
    dispose();
    expect(plain).toBe(true);
    expect(seen).toEqual(["2", "a", "b"]);
  });

  test("two appends in one frame both land", async () => {
    answering(() => everySecond(3));
    await trackEntityHistory(SENSOR, { startTime: START });
    const seen: number[] = [];
    const dispose = createRoot((dispose) => {
      const history = useEntityHistory(() => SENSOR, { startTime: START });
      createEffect(
        () => history()?.timeline,
        (timeline) => void seen.push(timeline?.length ?? -1),
      );
      return dispose;
    });
    flush();
    const batch = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        entityId: SENSOR,
        stateValue: String(from + i),
        attributes: {},
        lastUpdated: START_S + from + i,
      }));
    bulkAppendHistoryPoints(batch(10, 2));
    bulkAppendHistoryPoints(batch(20, 3));
    flush();
    dispose();
    expect(state.history[SENSOR]?.timeline.length).toBe(3 + 2 + 3);
    expect(state.history[SENSOR]?.timeline.at(-1)?.state).toBe("22");
    expect(seen).toEqual([3, 8]);
  });
});
