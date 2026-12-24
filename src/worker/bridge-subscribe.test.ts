import { createManualClock } from "@glasshome/widget-contract/clock";
import { afterEach, describe, expect, mock, test } from "bun:test";
import * as real from "home-assistant-js-websocket";
import { startWebRtcSession } from "../camera/webrtc";
import { setPrivilegedConn } from "../core/privileged-conn";
import { state } from "../core/store";
import { forceResubscribeForecasts, resetForecastTracking, trackForecast } from "../weather/track";
import { fetchForecastOnce } from "../weather/subscribe";
import type { MainToWorker } from "./protocol";

type Push = (message: unknown) => void;
type Asked = { type: string; forecast_type?: string };

let answer: (message: Asked, push: Push) => Promise<() => void>;
const asked: Asked[] = [];
const listeners = new Map<string, Array<() => void>>();

const fakeConnection = {
  addEventListener: (type: string, fn: () => void) =>
    void listeners.set(type, [...(listeners.get(type) ?? []), fn]),
  sendMessagePromise: async () => [],
  subscribeEvents: async (_push: Push, type: string) => {
    if (type === "core_config_updated") throw { code: "unauthorized", message: "Unauthorized" };
    return () => {};
  },
  subscribeMessage: (push: Push, message: Asked) => {
    asked.push(message);
    return answer(message, push);
  },
  ping: () => Promise.resolve("pong"),
  reconnect: () => {},
  close: () => {},
};

void mock.module("home-assistant-js-websocket", () => ({
  ...real,
  createConnection: async () => fakeConnection,
  createSocket: async () => ({ addEventListener: () => {} }),
}));

const { runHaBridgeWorker } = await import("./worker-main");
const { createHaBridge } = await import("./bridge-client");

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** The page's bridge and the worker's own code, joined by structured clone as a real Worker joins them. */
async function link() {
  asked.length = 0;
  listeners.clear();
  const scope = {
    postMessage: (m: unknown) => worker.onmessage?.({ data: structuredClone(m) } as MessageEvent),
    onmessage: null as ((ev: MessageEvent) => void) | null,
    location: { protocol: "http:", host: "dash.local" },
  };
  const worker = {
    postMessage: (m: MainToWorker) =>
      scope.onmessage?.({ data: structuredClone(m) } as MessageEvent),
    onmessage: null as ((ev: MessageEvent) => void) | null,
    terminate: () => {},
  };
  runHaBridgeWorker(scope);
  const bridge = createHaBridge(worker as unknown as Worker);
  await bridge.connect({ url: "http://ha.local:8123", proxyWsPath: "/ws" });
  return bridge;
}

const refusal = { code: "forecast_not_supported", message: "The entity does not support it" };

let open: Awaited<ReturnType<typeof link>> | null = null;

afterEach(() => {
  open?.disconnect();
  open = null;
  resetForecastTracking();
  setPrivilegedConn(null);
});

describe("a subscription through the worker", () => {
  test("a refusal rejects with Home Assistant's words", async () => {
    open = await link();
    answer = () => Promise.reject(refusal);
    await expect(open.conn.subscribeMessage(() => {}, { type: "x" })).rejects.toThrow(
      refusal.message,
    );
  });

  test("it resolves once Home Assistant accepts, and its close reaches Home Assistant", async () => {
    open = await link();
    let accept = () => {};
    let closed = 0;
    answer = () => new Promise((resolve) => (accept = () => resolve(() => void closed++)));
    let live = false;
    const subscribed = open.conn.subscribeMessage(() => {}, { type: "x" });
    void subscribed.then(() => (live = true));
    await settle();
    expect(live).toBe(false);
    accept();
    await (
      await subscribed
    )();
    await settle();
    expect(closed).toBe(1);
  });

  test("one in flight across a reconnect rejects, and closes if it is accepted later", async () => {
    open = await link();
    let accept = () => {};
    let closed = 0;
    answer = () => new Promise((resolve) => (accept = () => resolve(() => void closed++)));
    const subscribed = open.conn.subscribeMessage(() => {}, { type: "x" });
    const outcome = subscribed.then(
      () => "live",
      () => "rejected",
    );
    await settle();
    for (const fire of listeners.get("ready") ?? []) fire();
    expect(await outcome).toBe("rejected");
    accept();
    await settle();
    expect(closed).toBe(1);
  });

  test("terminating the bridge rejects what is still in flight", async () => {
    open = await link();
    answer = () => new Promise(() => {});
    const subscribed = open.conn.subscribeMessage(() => {}, { type: "x" });
    open.terminate();
    await expect(subscribed).rejects.toThrow("terminated");
  });

  test("a terminated bridge refuses at once, so a forecast it held is asked on the next one", async () => {
    open = await link();
    answer = () => new Promise(() => {});
    setPrivilegedConn(open.conn);
    trackForecast("weather.home", "daily");
    await settle();
    open.terminate();
    await expect(open.conn.sendMessagePromise({ type: "x" })).rejects.toThrow("terminated");

    open = await link();
    setPrivilegedConn(open.conn);
    answer = async () => () => {};
    await forceResubscribeForecasts();
    expect(asked.map((m) => m.forecast_type)).toEqual(["daily"]);
  });

  test("disconnecting rejects what is still in flight", async () => {
    open = await link();
    answer = () => new Promise(() => {});
    const subscribed = open.conn.subscribeMessage(() => {}, { type: "x" });
    await settle();
    open.disconnect();
    await expect(subscribed).rejects.toThrow("Connection lost");
  });

  test("a camera offer that fails before it is accepted is still closed", async () => {
    open = await link();
    let closed = 0;
    answer = async (_message, push) => {
      push({ type: "error", code: "webrtc_offer_failed", message: "No stream" });
      return () => void closed++;
    };
    setPrivilegedConn(open.conn);
    await expect(startWebRtcSession("camera.door", "offer", () => {})).rejects.toThrow("No stream");
    await settle();
    expect(closed).toBe(1);
  });

  test("a fetched forecast nobody answers times out, and closes if it is accepted later", async () => {
    open = await link();
    let accept = () => {};
    let closed = 0;
    answer = () => new Promise((resolve) => (accept = () => resolve(() => void closed++)));
    const clock = createManualClock(0);
    const outcome = fetchForecastOnce(open.conn, "weather.home", "hourly", clock).then(
      () => "answered",
      (error: Error) => error.message,
    );
    await clock.advance(10_000);
    expect(await outcome).toBe("Forecast subscription timeout");
    accept();
    await settle();
    expect(closed).toBe(1);
  });

  test("a refused registry event never fails the page's load", async () => {
    open = await link();
    const close = await open.conn.subscribeEvents(() => {}, "core_config_updated");
    expect(close).toBeFunction();
  });

  test("a US National Weather Service home gets its days", async () => {
    open = await link();
    answer = async (message, push) => {
      if (message.forecast_type !== "twice_daily") throw refusal;
      push({
        type: "twice_daily",
        forecast: [
          { datetime: "2026-12-24T06:00:00-05:00", temperature: 44, is_daytime: true },
          { datetime: "2026-12-24T18:00:00-05:00", temperature: 30, is_daytime: false },
        ],
      });
      return () => {};
    };
    setPrivilegedConn(open.conn);
    trackForecast("weather.nws", "daily");
    await forceResubscribeForecasts();
    expect(asked.map((m) => m.forecast_type)).toEqual(["daily", "twice_daily"]);
    expect(state.forecasts["weather.nws"]?.forecasts.daily).toEqual([
      { datetime: "2026-12-24T06:00:00-05:00", temperature: 44, temp_low: 30 },
    ]);
  });
});
