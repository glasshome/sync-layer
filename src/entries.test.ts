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
  ])
    expect(root).not.toHaveProperty(name);
});
