import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDataSource } from "../core/data-source";
import { resetStore, state } from "../core/store";
import { entityRegistryRow, type FakeHome, sampleHome, settle } from "../home-assistant/ha-wire";
import { homeAssistantSource } from "../home-assistant/source";
import { attachBridgeToStore, detachBridgeFromStore } from "./bridged";
import { registerEntity } from "./subscription-manager";

installDataSource(homeAssistantSource);

const YAML = "sensor.outdoor_template";
const BSSID = "sensor.pixel_wifi_bssid";
const BROKEN = "sensor.broken_row";

let home: FakeHome;
const cleanups: (() => void)[] = [];

async function connect(): Promise<void> {
  await attachBridgeToStore(home.bridge(), "http://ha.test");
  await settle();
}

function watch(id: string): void {
  cleanups.push(registerEntity(id));
}

const pending = (id: string) => state.registryPending[id] !== undefined;

beforeEach(() => {
  resetStore();
  home = sampleHome();
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  detachBridgeFromStore();
});

test("an entity loaded with the registry is known, row or not", async () => {
  home.set(YAML, { state: "4" });
  watch(YAML);
  await connect();
  expect(state.entities[YAML]?.state).toBe("4");
  expect(state.entityRegistry[YAML]).toBeUndefined();
  expect(pending(YAML)).toBe(false);
  expect(pending("sensor.temp")).toBe(false);
});

test("an entity first seen after the registry list waits for the next list", async () => {
  await connect();
  home.set(BSSID, { state: "aa:bb:cc:dd:ee:ff" });
  home.entityRegistry.push(entityRegistryRow(BSSID, { platform: "mobile_app" }));
  watch(BSSID);
  await settle();
  expect(state.entities[BSSID]?.state).toBe("aa:bb:cc:dd:ee:ff");
  expect(state.entityRegistry[BSSID]).toBeUndefined();
  expect(pending(BSSID)).toBe(true);

  home.fire("entity_registry_updated", { action: "create", entity_id: BSSID });
  await settle();
  expect(state.entityRegistry[BSSID]?.platform).toBe("mobile_app");
  expect(pending(BSSID)).toBe(false);
});

test("an entity with no registry row is known once a list after it lands", async () => {
  await connect();
  home.set(YAML, { state: "4" });
  watch(YAML);
  await settle();
  expect(pending(YAML)).toBe(true);

  home.fire("entity_registry_updated", { action: "update", entity_id: "sensor.temp" });
  await settle();
  expect(state.entityRegistry[YAML]).toBeUndefined();
  expect(pending(YAML)).toBe(false);
});

test("an entity whose registry row does not decode stays pending through every list", async () => {
  home.set(BROKEN, { state: "1" });
  home.entityRegistry.push({ ...entityRegistryRow(BROKEN), area_id: 7 });
  watch(BROKEN);
  await connect();
  expect(state.entities[BROKEN]?.state).toBe("1");
  expect(pending(BROKEN)).toBe(true);

  home.fire("entity_registry_updated", { action: "update", entity_id: "sensor.temp" });
  await settle();
  expect(pending(BROKEN)).toBe(true);
});

test("an entity that leaves the home leaves the pending set", async () => {
  await connect();
  home.set(YAML, { state: "4" });
  watch(YAML);
  await settle();
  expect(pending(YAML)).toBe(true);
  home.remove(YAML);
  await settle();
  expect(state.entities[YAML]).toBeUndefined();
  expect(pending(YAML)).toBe(false);
});

const RENAMED = "sensor.ann_phone_bssid";

function loadWithBssidRow(): void {
  home.set(BSSID, { state: "aa:bb:cc:dd:ee:ff" });
  home.entityRegistry.push(
    entityRegistryRow(BSSID, { platform: "mobile_app", device_id: "phone" }),
  );
}

test("a renamed sensor's old state stays pending once its row leaves, through every later list", async () => {
  loadWithBssidRow();
  await connect();
  expect(pending(BSSID)).toBe(false);

  const row = home.entityRegistry.find((r) => r.entity_id === BSSID);
  if (row) row.entity_id = RENAMED;
  home.fire("entity_registry_updated", { action: "update", entity_id: RENAMED });
  await settle();
  expect(state.entities[BSSID]?.state).toBe("aa:bb:cc:dd:ee:ff");
  expect(state.entityRegistry[BSSID]).toBeUndefined();
  expect(pending(BSSID)).toBe(true);

  home.fire("entity_registry_updated", { action: "update", entity_id: "sensor.temp" });
  await settle();
  expect(pending(BSSID)).toBe(true);
});

test("a removed device's sensors stay pending while their states are held", async () => {
  loadWithBssidRow();
  await connect();
  home.entityRegistry = home.entityRegistry.filter((r) => r.device_id !== "phone");
  home.fire("entity_registry_updated", { action: "remove", entity_id: BSSID });
  await settle();
  expect(state.entities[BSSID]?.state).toBe("aa:bb:cc:dd:ee:ff");
  expect(pending(BSSID)).toBe(true);
});

test("a sensor whose row comes back is no longer pending", async () => {
  loadWithBssidRow();
  await connect();
  const rows = home.entityRegistry;
  home.entityRegistry = rows.filter((r) => r.entity_id !== BSSID);
  home.fire("entity_registry_updated", { action: "remove", entity_id: BSSID });
  await settle();
  expect(pending(BSSID)).toBe(true);
  home.entityRegistry = rows;
  home.fire("entity_registry_updated", { action: "create", entity_id: BSSID });
  await settle();
  expect(state.entityRegistry[BSSID]?.platform).toBe("mobile_app");
  expect(pending(BSSID)).toBe(false);
});

test("a sensor whose row turns undecodable and then leaves the list stays pending", async () => {
  loadWithBssidRow();
  await connect();
  const row = home.entityRegistry.find((r) => r.entity_id === BSSID);
  if (row) row.area_id = 7;
  home.fire("entity_registry_updated", { action: "update", entity_id: BSSID });
  await settle();
  expect(pending(BSSID)).toBe(true);

  home.entityRegistry = home.entityRegistry.filter((r) => r.entity_id !== BSSID);
  home.fire("entity_registry_updated", { action: "remove", entity_id: BSSID });
  await settle();
  expect(state.entities[BSSID]?.state).toBe("aa:bb:cc:dd:ee:ff");
  expect(state.entityRegistry[BSSID]).toBeUndefined();
  expect(pending(BSSID)).toBe(true);
});
