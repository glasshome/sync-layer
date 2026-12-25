import { createManualClock } from "@glasshome/widget-contract/clock";
import { describe, expect, mock, test } from "bun:test";
import * as real from "home-assistant-js-websocket";
import type { WorkerToMain } from "./protocol";

const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_TIMEOUT_MS = 15_000;

const pings: Array<() => Promise<unknown>> = [];
const reconnects: number[] = [];

const listeners = new Map<string, Array<() => void>>();
const emit = (type: string) => listeners.get(type)?.forEach((fn) => fn());

const sent: string[] = [];
const calls: unknown[] = [];
const haEvents = new Map<string, Array<() => void>>();

const fakeConnection = {
  addEventListener: (type: string, fn: () => void) =>
    void listeners.set(type, [...(listeners.get(type) ?? []), fn]),
  sendMessagePromise: async (message: { type: string }) => {
    sent.push(message.type);
    if (message.type === "call_service") calls.push(message);
    return [];
  },
  subscribeEvents: async (fn: () => void, type: string) => {
    haEvents.set(type, [...(haEvents.get(type) ?? []), fn]);
    return () => {};
  },
  ping: () => (pings.shift() ?? (() => Promise.resolve("pong")))(),
  reconnect: () => void reconnects.push(1),
  close: () => {},
};

void mock.module("home-assistant-js-websocket", () => ({
  ...real,
  createConnection: async () => fakeConnection,
  createSocket: async () => ({ addEventListener: () => {} }),
}));

const { runHaBridgeWorker } = await import("./worker-main");

async function startWorker() {
  listeners.clear();
  haEvents.clear();
  const clock = createManualClock(0);
  const posted: WorkerToMain[] = [];
  const scope = {
    postMessage: (m: unknown) => void posted.push(m as WorkerToMain),
    onmessage: null as ((ev: MessageEvent) => void) | null,
    location: { protocol: "http:", host: "dash.local" },
    clock,
  };
  runHaBridgeWorker(scope);
  await scope.onmessage?.({
    data: { k: "connect", url: "http://ha.local:8123", proxyWsPath: "/ws" },
  } as MessageEvent);
  return { clock, posted, scope };
}

describe("worker heartbeat", () => {
  test("ten answered pings leave only the heartbeat interval pending", async () => {
    const { clock, scope } = await startWorker();
    await clock.advance(HEARTBEAT_INTERVAL_MS * 10);
    expect(clock.pending()).toBe(1);
    await scope.onmessage?.({ data: { k: "disconnect" } } as MessageEvent);
    expect(clock.pending()).toBe(0);
  });

  test("a ping that outlives its deadline reconnects", async () => {
    pings.length = 0;
    reconnects.length = 0;
    const { clock, posted } = await startWorker();
    pings.push(() => new Promise(() => {}));
    await clock.advance(HEARTBEAT_INTERVAL_MS);
    expect(reconnects.length).toBe(0);
    await clock.advance(HEARTBEAT_TIMEOUT_MS);
    expect(reconnects.length).toBe(1);
    expect(posted).toContainEqual({ k: "conn", state: "reconnecting", reason: "ping_timeout" });
  });

  test("a closed connection is not pinged; the heartbeat comes back when it is ready again", async () => {
    reconnects.length = 0;
    const { clock, posted } = await startWorker();
    emit("disconnected");
    pings.push(() => Promise.reject(new Error("closed")));
    await clock.advance(HEARTBEAT_INTERVAL_MS * 10);
    expect(clock.pending()).toBe(0);
    expect(reconnects.length).toBe(0);
    expect(posted).not.toContainEqual({ k: "conn", state: "reconnecting", reason: "ping_timeout" });
    emit("ready");
    await clock.advance(HEARTBEAT_INTERVAL_MS);
    expect(reconnects.length).toBe(1);
  });

  test("a rejected ping reconnects", async () => {
    reconnects.length = 0;
    const { clock } = await startWorker();
    pings.push(() => Promise.reject(new Error("closed")));
    await clock.advance(HEARTBEAT_INTERVAL_MS);
    expect(reconnects.length).toBe(1);
  });
});

describe("worker registry mirror", () => {
  test("a burst of registry events costs one fetch of each list", async () => {
    await startWorker();
    for (let i = 0; i < 50; i++) await null;
    sent.length = 0;

    for (let i = 0; i < 5; i++)
      for (const type of [
        "entity_registry_updated",
        "device_registry_updated",
        "area_registry_updated",
      ])
        for (const fire of haEvents.get(type) ?? []) fire();
    for (let i = 0; i < 50; i++) await null;

    expect(sent.filter((t) => t === "config/entity_registry/list")).toHaveLength(1);
    expect(sent.filter((t) => t === "config/device_registry/list")).toHaveLength(1);
  });
});

describe("worker command route", () => {
  async function widget(caps: unknown[]) {
    const { posted, scope } = await startWorker();
    const channel = new MessageChannel();
    await scope.onmessage?.({
      data: { k: "register_widget", widgetId: "w1", caps },
      ports: [channel.port2],
    } as unknown as MessageEvent);
    const ask = (message: unknown) =>
      new Promise<unknown>((resolve) => {
        channel.port1.onmessage = (ev) => resolve(ev.data);
        channel.port1.postMessage(message);
      });
    return { posted, ask, close: () => channel.port1.close() };
  }

  test("an allowed command reaches the home as the services it lowers to", async () => {
    calls.length = 0;
    const { ask, close } = await widget([
      { domain: "switch", access: "control", entities: ["switch.kettle", "input_boolean.guest"] },
    ]);
    const reply = await ask({
      id: 1,
      rpc: {
        kind: "switch",
        command: "power",
        entityIds: ["switch.kettle", "input_boolean.guest"],
        value: true,
      },
    });
    close();
    expect(reply).toEqual({ id: 1, ok: true });
    expect(calls).toEqual([
      {
        type: "call_service",
        domain: "switch",
        service: "turn_on",
        service_data: {},
        target: { entity_id: ["switch.kettle"] },
      },
      {
        type: "call_service",
        domain: "input_boolean",
        service: "turn_on",
        service_data: {},
        target: { entity_id: ["input_boolean.guest"] },
      },
    ]);
  });

  test("a refused command sends nothing and tells the host", async () => {
    calls.length = 0;
    const { ask, posted, close } = await widget([{ domain: "switch", access: "control" }]);
    const reply = await ask({
      id: 2,
      rpc: { kind: "switch", command: "power", entityIds: ["input_boolean.guest"], value: true },
    });
    close();
    expect(reply).toMatchObject({ id: 2, ok: false, code: "CAPABILITY_DENIED" });
    expect(calls).toEqual([]);
    expect(posted).toContainEqual(
      expect.objectContaining({ k: "denial", widgetId: "w1", domain: "switch", service: "power" }),
    );
  });

  test("a command word the contract does not know is refused", async () => {
    calls.length = 0;
    const { ask, close } = await widget([{ domain: "light", access: "control" }]);
    const reply = await ask({
      id: 3,
      rpc: { kind: "light", command: "turn_on", entityIds: ["light.a"] },
    });
    close();
    expect(reply).toMatchObject({ id: 3, ok: false, code: "CAPABILITY_DENIED" });
    expect(calls).toEqual([]);
  });

  test("an allowed command with no form for its value answers unsupported", async () => {
    calls.length = 0;
    const { ask, close } = await widget([{ domain: "light", access: "control" }]);
    const reply = await ask({
      id: 4,
      rpc: { kind: "light", command: "level", entityIds: ["light.a"], value: 400 },
    });
    close();
    expect(reply).toMatchObject({ id: 4, ok: false, code: "UNSUPPORTED" });
    expect(calls).toEqual([]);
  });

  test("the host's facts choose the stepped slat service", async () => {
    calls.length = 0;
    const { ask, close } = await widget([{ domain: "cover", access: "control" }]);
    const reply = await ask({
      id: 5,
      rpc: {
        kind: "cover",
        command: "tilt",
        entityIds: ["cover.blind"],
        value: 0,
        facts: { steppedTilt: ["cover.blind"], stopsTilt: "not a list" },
      },
    });
    close();
    expect(reply).toEqual({ id: 5, ok: true });
    expect(calls).toEqual([
      {
        type: "call_service",
        domain: "cover",
        service: "close_cover_tilt",
        service_data: {},
        target: { entity_id: ["cover.blind"] },
      },
    ]);
  });

  test("the host's facts say who a link takes out, and a grant covers them", async () => {
    calls.length = 0;
    const link = {
      kind: "media_player",
      command: "members",
      entityIds: ["media_player.den"],
      value: ["media_player.den"],
      facts: { groups: { "media_player.den": ["media_player.den", "media_player.loft"] } },
    };
    const every = await widget([{ domain: "media_player", access: "control" }]);
    expect(await every.ask({ id: 6, rpc: link })).toEqual({ id: 6, ok: true });
    every.close();
    expect(calls).toEqual([
      {
        type: "call_service",
        domain: "media_player",
        service: "unjoin",
        service_data: {},
        target: { entity_id: ["media_player.loft"] },
      },
    ]);
    calls.length = 0;
    const den = await widget([
      { domain: "media_player", access: "control", entities: ["media_player.den"] },
    ]);
    expect(await den.ask({ id: 7, rpc: link })).toMatchObject({ ok: false });
    den.close();
    expect(calls).toEqual([]);
  });

  test("a link that changes nothing is accepted without a call", async () => {
    calls.length = 0;
    const { ask, close } = await widget([{ domain: "media_player", access: "control" }]);
    const reply = await ask({
      id: 8,
      rpc: {
        kind: "media_player",
        command: "members",
        entityIds: ["media_player.den"],
        value: ["media_player.den"],
        facts: { groups: { "media_player.den": "not a list" } },
      },
    });
    close();
    expect(reply).toEqual({ id: 8, ok: true });
    expect(calls).toEqual([]);
  });
});
