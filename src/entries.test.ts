import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const transpiler = new Bun.Transpiler({ loader: "ts" });

function reachedFiles(entry: string, onDemand = true): string[] {
  const seen = new Set<string>();
  const pending = [resolve(import.meta.dir, "..", entry)];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const { path, kind } of transpiler.scanImports(readFileSync(file, "utf8"))) {
      if (!path.startsWith(".") || (kind === "dynamic-import" && !onDemand)) continue;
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

test("a host that shows no demo loads no demo house", () => {
  const loaded = reachedFiles("src/demo/index.ts", false);
  expect(loaded.map((file) => relative(import.meta.dir, file)).sort()).toEqual([
    "demo/ids.ts",
    "demo/index.ts",
  ]);
});

test("a demo that starts waits for one download", () => {
  const provider = "src/demo/demo-provider.ts";
  expect(reachedFiles(provider, false).sort()).toEqual(reachedFiles(provider).sort());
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
});

const SURFACE = {
  root: [],
  solid: [
    "useArea",
    "useAreas",
    "useCalendarEvents",
    "useConnection",
    "useEntities",
    "useEntity",
    "useForecast",
    "useHassConfig",
    "useHistory",
    "useHome",
  ],
  host: [
    "BridgeInvalidAuthError",
    "RegistryMirror",
    "WIDGET_HASS_CONFIG_KEYS",
    "WIDGET_REGISTRY_KEYS",
    "applyBridgeConnState",
    "attachBridgeToStore",
    "byDomain",
    "callService",
    "createHaBridge",
    "detachBridgeFromStore",
    "disconnect",
    "enforceCommand",
    "enforceServiceCall",
    "fetchForecast",
    "getRawEntityView",
    "getStream",
    "getWebRtcClientConfig",
    "grantsCommand",
    "homeAssistantAdapter",
    "homeAssistantSource",
    "installDataSource",
    "rawEntityData",
    "rawEntityView",
    "registerEntity",
    "reloadAfterBridgeReconnect",
    "sendWebRtcCandidate",
    "startWebRtcSession",
    "state",
    "stateAttribute",
    "trackEntityHistory",
    "untrackEntityHistory",
    "useStore",
    "withCommandFacts",
  ],
  guest: [
    "byDomain",
    "callService",
    "getEntityView",
    "getRawEntityView",
    "getStream",
    "getWebRtcClientConfig",
    "hassMediaUrl",
    "historyStateToTimeline",
    "installDataSource",
    "rawEntityData",
    "rawEntityView",
    "sendWebRtcCandidate",
    "setPrivilegedConn",
    "setState",
    "startWebRtcSession",
    "state",
    "stateAttribute",
  ],
};

test("each entry carries exactly its names (03.11, R-65)", async () => {
  const entries = {
    root: await import("./index"),
    solid: await import("./solid/index"),
    host: await import("./host"),
    guest: await import("./guest"),
  };
  for (const [entry, names] of Object.entries(SURFACE))
    expect([entry, Object.keys(entries[entry as keyof typeof entries]).sort()]).toEqual([
      entry,
      names,
    ]);
});

test("solid-js is a required peer", async () => {
  const pkg = await import("../package.json");
  expect(pkg.peerDependenciesMeta?.["solid-js"]?.optional).not.toBe(true);
});

describe("README", () => {
  const readme = readFileSync(resolve(import.meta.dir, "..", "README.md"), "utf8");
  const pkg = JSON.parse(readFileSync(resolve(import.meta.dir, "..", "package.json"), "utf8"));
  const subpaths = Object.keys(pkg.exports)
    .filter((key: string) => key !== "./package.json")
    .map((key: string) => (key === "." ? "" : key.slice(1)));
  const sections = readme.split(/^### /m).slice(1);
  const sectionOf = (subpath: string) =>
    sections.find((section) => section.startsWith(`\`@glasshome/sync-layer${subpath}\``));

  test("every entry has a section with one audience word", () => {
    for (const subpath of subpaths) {
      const section = sectionOf(subpath);
      expect(section).toBeDefined();
      const words = ["widget-reachable", "host", "guest"].filter((word) =>
        new RegExp(`^Audience: ${word}\\.`, "m").test(section ?? ""),
      );
      expect(words).toHaveLength(1);
    }
  });

  test("host, guest, worker and demo promise no semver (R-64)", () => {
    for (const subpath of ["/host", "/guest", "/worker", "/demo"])
      expect(sectionOf(subpath)).toContain("no semver promise");
  });

  test("names no entry that does not exist", () => {
    expect(readme).not.toContain("./testing");
    expect(readme).not.toContain("/testing");
    expect(readme).not.toContain("demo-ids");
  });
});
