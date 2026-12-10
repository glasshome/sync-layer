import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { resetStore, state } from "../core/store";
import { configWire } from "../home-assistant/ha-wire";
import type { HaBridge } from "../worker/bridge-client";
import { applyBridgeConnState, attachBridgeToStore, detachBridgeFromStore } from "./bridged";

function bridge() {
  const gate = Promise.withResolvers<void>();
  const conn = {
    sendMessagePromise: async <T>(message: { type: string }) => {
      if (message.type === "get_states") await gate.promise;
      return (message.type === "get_config" ? configWire() : []) as T;
    },
    subscribeEvents: async () => () => {},
  };
  return { gate, bridge: { conn } as unknown as HaBridge };
}

describe("the store's loaded flag", () => {
  beforeEach(() => resetStore());
  afterEach(() => {
    detachBridgeFromStore();
    resetStore();
  });

  test("is false while connected and loading, true once the load resolves, and holds through a drop", async () => {
    const { gate, bridge: fake } = bridge();
    const attached = attachBridgeToStore(fake, "http://ha.local");

    flush();
    expect(state.connectionState).toBe("connected");
    expect(state.entitiesLoaded).toBe(false);

    gate.resolve();
    await attached;
    flush();
    expect(state.entitiesLoaded).toBe(true);

    applyBridgeConnState("reconnecting");
    applyBridgeConnState("disconnected");
    flush();
    expect(state.entitiesLoaded).toBe(true);

    detachBridgeFromStore();
    flush();
    expect(state.entitiesLoaded).toBe(false);
  });
});
