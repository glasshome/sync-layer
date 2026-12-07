import { describe, expect, test } from "bun:test";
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
    "WIDGET_HASS_CONFIG_KEYS",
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

test("the root carries no dead name (03.4)", async () => {
  const root = await import("./index");
  for (const name of [
    "VERSION",
    "area",
    "areas",
    "entity",
    "entities",
    "entitiesByAreaAndDomain",
    "entitiesWhere",
    "searchEntities",
    "batchEntityUpdates",
    "batchServiceCalls",
    "sendCommand",
    "toggle",
    "turnOff",
    "turnOn",
    "updateEntity",
    "getConnectionState",
    "isConnected",
    "fetchStream",
    "fetchStreamData",
    "refreshStream",
    "fetchEnergyPreferences",
    "buildAreaView",
    "buildDeviceView",
    "getAreaView",
    "getAreaViews",
    "buildEntityView",
    "entityViewEquals",
    "getAllEntityViews",
    "getEntityViews",
    "DOMAINS_USE_LAST_UPDATED",
    "entityIdHistoryNeedsAttributes",
    "LINE_ATTRIBUTES_TO_KEEP",
    "NEED_ATTRIBUTE_DOMAINS",
    "fetchEntityHistory",
    "fetchHistory",
    "appendHistoryPoint",
    "bulkAppendHistoryPoints",
    "MAX_HISTORY_POINTS",
    "isHistoryTracked",
    "fetchStatisticsDuringPeriod",
    "normalizeStatisticTime",
    "fetchForecastData",
    "fetchForecasts",
    "getForecast",
    "refreshForecast",
    "refreshForecasts",
  ])
    expect(root).not.toHaveProperty(name);
  for (const name of ["getEntityView", "hassMediaUrl", "fetchForecast"])
    expect(root).toHaveProperty(name);
});

test("the raw store and SDK 1 hooks leave the widget entries (03.11)", async () => {
  const [root, solid, host, guest] = await Promise.all([
    import("./index"),
    import("./solid/index"),
    import("./host"),
    import("./guest"),
  ]);
  for (const name of ["state", "trackEntityHistory", "untrackEntityHistory", "getForecasts"])
    expect(root).not.toHaveProperty(name);
  for (const name of [
    "useStore",
    "useCamera",
    "useCurrency",
    "useUnitSystem",
    "useToggle",
    "useTurnOn",
    "useTurnOff",
    "useService",
    "useEntityHistory",
    "useEntityStatistics",
  ])
    expect(solid).not.toHaveProperty(name);
  for (const name of [
    "useArea",
    "useAreas",
    "useConnection",
    "useEntities",
    "useEntity",
    "useHistory",
    "useForecast",
    "useHassConfig",
    "useHome",
    "useCalendarEvents",
  ])
    expect(solid).toHaveProperty(name);
  for (const name of ["state", "useStore", "trackEntityHistory", "untrackEntityHistory"])
    expect(host).toHaveProperty(name);
  expect(guest).toHaveProperty("state");
});

test("./solid carries no dead name (03.4)", async () => {
  const solid = await import("./solid/index");
  for (const name of [
    "useEntityState",
    "useLocale",
    "allEntityIds",
    "byArea",
    "byDevice",
    "byFloor",
    "byLabel",
    "byDomain",
    "byKind",
    "useTemperatureUnit",
  ])
    expect(solid).not.toHaveProperty(name);
});

test("./host and ./guest carry byDomain, the settings picker's index", async () => {
  expect(await import("./host")).toHaveProperty("byDomain");
  expect(await import("./guest")).toHaveProperty("byDomain");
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
