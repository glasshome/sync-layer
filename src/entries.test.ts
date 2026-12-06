import { expect, test } from "bun:test";

test("the host entry carries host lifecycle and the store", async () => {
  const host = await import("./host");
  for (const name of [
    "attachBridgeToStore",
    "detachBridgeFromStore",
    "applyBridgeConnState",
    "reloadAfterBridgeReconnect",
    "createHaBridge",
    "disconnect",
    "BridgeInvalidAuthError",
    "state",
    "registerEntity",
    "useStore",
    "trackEntityHistory",
    "untrackEntityHistory",
  ])
    expect(host).toHaveProperty(name);
});

test("the root carries no host lifecycle", async () => {
  const root = await import("./index");
  for (const name of [
    "claimHostApi",
    "runHaBridgeWorker",
    "BridgeInvalidAuthError",
    "registerEntity",
    "attachBridgeToStore",
    "detachBridgeFromStore",
    "applyBridgeConnState",
    "reloadAfterBridgeReconnect",
    "createHaBridge",
    "disconnect",
    "useStore",
    "loadDemoHouse",
    "resetDemo",
    "unloadDemoData",
  ])
    expect(root).not.toHaveProperty(name);
});

test("demo lives on ./demo only", async () => {
  const demo = await import("./demo/index");
  for (const name of [
    "loadDemoHouse",
    "resetDemo",
    "unloadDemoData",
    "isDemoMode",
    "DEMO_ENTITY_IDS",
  ])
    expect(demo).toHaveProperty(name);
  expect(await import("./index")).not.toHaveProperty("isDemoMode");
});
