import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const transpiler = new Bun.Transpiler({ loader: "ts" });

function reachedFiles(entry: string): string[] {
  const seen = new Set<string>();
  const pending = [resolve(import.meta.dir, "..", entry)];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const { path } of transpiler.scanImports(readFileSync(file, "utf8"))) {
      if (!path.startsWith(".")) continue;
      const base = resolve(dirname(file), path);
      const hit = [`${base}.ts`, `${base}/index.ts`].find((candidate) => existsSync(candidate));
      if (hit) pending.push(hit);
    }
  }
  return [...seen];
}

test("widget entries reach no demo, worker or wire module", () => {
  for (const entry of ["src/index.ts", "src/solid/index.ts", "src/guest.ts"])
    expect(
      reachedFiles(entry).filter((file) => /\/demo\/|\/worker\/|core\/wire\.ts$/.test(file)),
    ).toEqual([]);
});

test("Home Assistant calls live on ./guest and ./host, never the root (R-65)", async () => {
  const [root, guest, host] = await Promise.all([
    import("./index"),
    import("./guest"),
    import("./host"),
  ]);
  for (const name of [
    "callService",
    "getStream",
    "getWebRtcClientConfig",
    "sendWebRtcCandidate",
    "startWebRtcSession",
  ]) {
    expect(root).not.toHaveProperty(name);
    expect(guest).toHaveProperty(name);
    expect(host).toHaveProperty(name);
  }
});

test("the host installs a data source; the guest carries the seams", async () => {
  const [guest, host] = await Promise.all([import("./guest"), import("./host")]);
  for (const name of ["installDataSource", "homeAssistantSource"])
    expect(host).toHaveProperty(name);
  for (const name of [
    "installDataSource",
    "setState",
    "setPrivilegedConn",
    "historyStateToTimeline",
  ])
    expect(guest).toHaveProperty(name);
});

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
