import { createManualClock } from "@glasshome/widget-contract/clock";
import { DEMO_HOME_STATES } from "@glasshome/widget-contract/demo-home";
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { flush } from "solid-js";
import { state } from "../core/store";
import { extractDomain } from "../core/types";
import { loadDemoHouse, parseDemoOverrides, resetDemo, unloadDemoData } from "./demo-provider";
import { advanceDemoTo, applyDemoServiceCall, demoCallLog, demoModel } from "./demo-session";
import { KINDS } from "./kinds";
import { localTime } from "./world/local-time";

const NOW = Date.parse("2026-06-21T12:00:00Z");

function memoryLocalStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

interface ServiceCall {
  service: string;
  data?: Record<string, unknown>;
}

// Every service an official widget sends must change demo state, or its optimistic UI snaps back.
interface ServiceCase extends ServiceCall {
  entityId: string;
  /** Calls on the same entity that set the state the case starts from, in a fresh house. */
  given?: ServiceCall[];
  /** Sim time to run after the call, for devices that travel. */
  settleMs?: number;
  expected: (e: (typeof state.entities)[string]) => void;
}

const CASES: ServiceCase[] = [
  {
    entityId: "switch.coffee_machine",
    service: "turn_on",
    expected: (e) => expect(e.state).toBe("on"),
  },
  {
    entityId: "switch.coffee_machine",
    service: "turn_off",
    expected: (e) => expect(e.state).toBe("off"),
  },
  {
    entityId: "switch.coffee_machine",
    service: "toggle",
    given: [{ service: "turn_off" }],
    expected: (e) => expect(e.state).toBe("on"),
  },
  {
    entityId: "light.living_room_main",
    service: "turn_on",
    data: { brightness_pct: 40 },
    expected: (e) => expect(e.attributes.brightness).toBe(102),
  },
  {
    entityId: "light.living_room_main",
    service: "turn_on",
    data: { brightness_pct: 0 },
    expected: (e) => expect(e.state).toBe("off"),
  },
  {
    entityId: "light.living_room_main",
    service: "turn_on",
    data: { hs_color: [120, 60] },
    expected: (e) => expect(e.attributes.hs_color).toEqual([120, 60]),
  },
  {
    entityId: "light.living_room_main",
    service: "turn_on",
    data: { color_temp_kelvin: 3200 },
    expected: (e) => expect(e.attributes.color_temp_kelvin).toBe(3200),
  },
  {
    entityId: "button.restart_home_assistant",
    service: "press",
    expected: (e) => expect(e.state).not.toBe("unknown"),
  },
  {
    entityId: "scene.movie_night",
    service: "turn_on",
    expected: (e) => expect(e.state).not.toBe("scening"),
  },
  {
    entityId: "lock.front_door_lock",
    service: "unlock",
    expected: (e) => expect(e.state).toBe("unlocked"),
  },
  {
    entityId: "lock.front_door_lock",
    service: "lock",
    expected: (e) => expect(e.state).toBe("locked"),
  },
  {
    entityId: "cover.living_room_blinds",
    service: "close_cover",
    settleMs: 10_000,
    expected: (e) => {
      expect(e.state).toBe("closed");
      expect(e.attributes.current_position).toBe(0);
    },
  },
  {
    entityId: "cover.living_room_blinds",
    service: "open_cover",
    settleMs: 10_000,
    expected: (e) => {
      expect(e.state).toBe("open");
      expect(e.attributes.current_position).toBe(100);
    },
  },
  {
    entityId: "cover.living_room_blinds",
    service: "toggle",
    given: [{ service: "open_cover" }],
    settleMs: 10_000,
    expected: (e) => expect(e.state).toBe("closed"),
  },
  {
    entityId: "cover.living_room_blinds",
    service: "set_cover_position",
    settleMs: 10_000,
    data: { position: 55 },
    expected: (e) => {
      expect(e.attributes.current_position).toBe(55);
      expect(e.state).toBe("open");
    },
  },
  {
    entityId: "cover.living_room_shutters",
    service: "open_cover_tilt",
    expected: (e) => expect(e.attributes.current_tilt_position).toBe(100),
  },
  {
    entityId: "cover.living_room_shutters",
    service: "set_cover_tilt_position",
    data: { tilt_position: 30 },
    expected: (e) => expect(e.attributes.current_tilt_position).toBe(30),
  },
  {
    entityId: "cover.living_room_shutters",
    service: "close_cover_tilt",
    expected: (e) => expect(e.attributes.current_tilt_position).toBe(0),
  },
  {
    entityId: "climate.living_room_thermostat",
    service: "set_temperature",
    data: { temperature: 23.5 },
    expected: (e) => expect(e.attributes.temperature).toBe(23.5),
  },
  {
    entityId: "climate.living_room_thermostat",
    service: "set_temperature",
    data: { target_temp_low: 19, target_temp_high: 25 },
    expected: (e) => {
      expect(e.attributes.target_temp_low).toBe(19);
      expect(e.attributes.target_temp_high).toBe(25);
    },
  },
  {
    entityId: "climate.living_room_thermostat",
    service: "set_hvac_mode",
    data: { hvac_mode: "cool" },
    expected: (e) => expect(e.state).toBe("cool"),
  },
  {
    entityId: "climate.office_heat_pump",
    service: "set_fan_mode",
    data: { fan_mode: "high" },
    expected: (e) => expect(e.attributes.fan_mode).toBe("high"),
  },
  {
    entityId: "climate.office_heat_pump",
    service: "set_preset_mode",
    data: { preset_mode: "away" },
    expected: (e) => expect(e.attributes.preset_mode).toBe("away"),
  },
  {
    entityId: "fan.bedroom_ceiling",
    service: "set_percentage",
    data: { percentage: 33 },
    expected: (e) => {
      expect(e.attributes.percentage).toBe(33);
      expect(e.state).toBe("on");
    },
  },
  {
    entityId: "fan.bedroom_ceiling",
    service: "set_percentage",
    data: { percentage: 0 },
    expected: (e) => expect(e.state).toBe("off"),
  },
  {
    entityId: "fan.bedroom_ceiling",
    service: "toggle",
    given: [{ service: "set_percentage", data: { percentage: 0 } }],
    expected: (e) => expect(e.state).toBe("on"),
  },
  {
    entityId: "fan.bedroom_ceiling",
    service: "set_direction",
    data: { direction: "reverse" },
    expected: (e) => expect(e.attributes.current_direction).toBe("reverse"),
  },
  {
    entityId: "fan.air_purifier",
    service: "set_preset_mode",
    data: { preset_mode: "sleep" },
    expected: (e) => {
      expect(e.attributes.preset_mode).toBe("sleep");
      expect(e.state).toBe("on");
    },
  },
  {
    entityId: "fan.air_purifier",
    service: "oscillate",
    data: { oscillating: true },
    expected: (e) => expect(e.attributes.oscillating).toBe(true),
  },
  {
    entityId: "water_heater.boiler",
    service: "set_temperature",
    data: { temperature: 55 },
    expected: (e) => expect(e.attributes.temperature).toBe(55),
  },
  {
    entityId: "water_heater.boiler",
    service: "set_operation_mode",
    data: { operation_mode: "performance" },
    expected: (e) => expect(e.state).toBe("performance"),
  },
  {
    entityId: "water_heater.boiler",
    service: "set_away_mode",
    data: { away_mode: true },
    expected: (e) => expect(e.attributes.away_mode).toBe("on"),
  },
  {
    entityId: "media_player.living_room_speaker",
    service: "volume_set",
    data: { volume_level: 0.7 },
    expected: (e) => expect(e.attributes.volume_level).toBe(0.7),
  },
  {
    entityId: "media_player.living_room_speaker",
    service: "media_play_pause",
    given: [{ service: "media_play" }],
    expected: (e) => expect(e.state).toBe("paused"),
  },
  {
    entityId: "media_player.living_room_speaker",
    service: "media_next_track",
    expected: (e) => expect(e.attributes.media_title).toBe("Sunday Morning"),
  },
  {
    entityId: "media_player.living_room_speaker",
    service: "media_previous_track",
    given: [{ service: "media_next_track" }],
    expected: (e) => expect(e.attributes.media_title).toBe("Lo-fi Beats"),
  },
  {
    entityId: "media_player.living_room_speaker",
    service: "select_source",
    data: { source: "Spotify" },
    expected: (e) => expect(e.attributes.source).toBe("Spotify"),
  },
];

describe("applyDemoServiceCall covers every widget service", () => {
  beforeEach(async () => {
    await loadDemoHouse({ clock: { pinned: "2026-06-21T18:00:00Z", seed: 1 } });
  });
  afterEach(unloadDemoData);

  for (const c of CASES) {
    test(`${extractDomain(c.entityId)}.${c.service}`, () => {
      const domain = extractDomain(c.entityId);
      for (const call of [...(c.given ?? []), c]) {
        applyDemoServiceCall(domain, call.service, call.data ?? {}, { entity_id: c.entityId });
        const model = demoModel();
        if (c.settleMs && model) advanceDemoTo(model.nowMs + c.settleMs);
      }
      flush();
      const entity = state.entities[c.entityId];
      expect(entity).toBeDefined();
      if (entity) c.expected(entity);
    });
  }
});

describe("demo house provider", () => {
  afterEach(unloadDemoData);

  test("pinned load is identical across process time zones", async () => {
    await loadDemoHouse({ clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } });
    const snap = JSON.stringify(
      Object.keys(state.entities)
        .sort()
        .map((id) => [id, state.entities[id]?.state]),
    );
    expect(snap).toMatchSnapshot();
    unloadDemoData();
  });

  test("pinned mode starts no ticker", async () => {
    const time = createManualClock(NOW);
    await loadDemoHouse({ clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 }, time });
    expect(time.pending()).toBe(0);
    unloadDemoData();
  });

  test("URL overrides", () => {
    const now = Date.parse("2026-06-21T08:00:00Z");
    expect(parseDemoOverrides("?demo-time=19:30&demo-seed=4", "UTC", now)).toEqual({
      pinnedMs: Date.parse("2026-06-21T19:30:00Z"),
      seed: 4,
    });
    expect(parseDemoOverrides("?demo-speed=60", "UTC", now)).toEqual({ speed: 60 });
    expect(parseDemoOverrides("?demo-time=nope", "UTC", now)).toEqual({});
    expect(parseDemoOverrides("?demo-speed=1e308", "UTC", now)).toEqual({ speed: 3600 });
    expect(parseDemoOverrides("?demo-speed=1e6", "UTC", now)).toEqual({ speed: 3600 });
    expect(parseDemoOverrides("?demo-speed=Infinity", "UTC", now)).toEqual({});
    expect(parseDemoOverrides("?demo-speed=-2", "UTC", now)).toEqual({});
  });

  test("a huge sim gap resettles fast", async () => {
    await loadDemoHouse({ clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } });
    const target = Date.parse("2027-06-21T12:00:00Z");
    advanceDemoTo(target);
    expect(demoModel()?.nowMs).toBe(target);
    advanceDemoTo(Number.POSITIVE_INFINITY);
    expect(demoModel()?.nowMs).toBe(target);
  });

  test("resettling costs the same however far the gap", async () => {
    const spies = Object.values(KINDS).map((k) => spyOn(k, "apply"));
    const applies = async (target: string) => {
      await loadDemoHouse({ clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } });
      for (const sp of spies) sp.mockClear();
      advanceDemoTo(Date.parse(target));
      return spies.reduce((n, sp) => n + sp.mock.calls.length, 0);
    };
    try {
      const sixMonths = await applies("2026-12-21T12:00:00Z");
      const year = await applies("2027-06-21T12:00:00Z");
      expect(sixMonths).toBeGreaterThan(0);
      expect(year / sixMonths).toBeLessThanOrEqual(1.1);
    } finally {
      for (const sp of spies) sp.mockRestore();
    }
  });

  test("a call no target of which is mocked is not logged", async () => {
    await loadDemoHouse({ clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } });
    applyDemoServiceCall("light", "turn_on", {}, { entity_id: "light.does_not_exist" });
    applyDemoServiceCall("switch", "flash", {}, { entity_id: "switch.coffee_machine" });
    expect(demoCallLog()).toEqual([]);
    applyDemoServiceCall(
      "light",
      "turn_off",
      {},
      { entity_id: ["light.does_not_exist", "light.hallway"] },
    );
    expect(demoCallLog().length).toBe(1);
  });

  test("the in-memory log records every applied call", async () => {
    await loadDemoHouse({ clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } });
    for (let i = 0; i < 3; i++)
      applyDemoServiceCall("switch", "toggle", {}, { entity_id: "switch.coffee_machine" });
    expect(demoCallLog().length).toBe(3);
  });

  test("an invalid pinned time rejects without touching the running session", async () => {
    const time = createManualClock(NOW);
    await loadDemoHouse({ clock: "live", search: "", time });
    const model = demoModel();
    const before = model?.nowMs;

    await expect(loadDemoHouse({ clock: { pinned: "not-a-date", seed: 1 } })).rejects.toThrow();

    expect(demoModel()).toBe(model);
    expect(Object.keys(state.entities).length).toBeGreaterThan(0);
    await time.advance(1000);
    expect(demoModel()?.nowMs ?? 0).toBeGreaterThan(before ?? 0);
  });

  test("live mode moves a cover over wall time", async () => {
    // demo-speed=20 compresses the cover's 8 s travel into one ticker interval, no real wait needed.
    const time = createManualClock(NOW);
    await loadDemoHouse({ clock: "live", search: "?demo-speed=20", time });
    applyDemoServiceCall("cover", "close_cover", {}, { entity_id: "cover.living_room_blinds" });
    await time.advance(1000);
    expect(state.entities["cover.living_room_blinds"]?.attributes.current_position).toBe(0);
    expect(state.entities["cover.living_room_blinds"]?.state).toBe("closed");

    applyDemoServiceCall("cover", "open_cover", {}, { entity_id: "cover.living_room_blinds" });
    await time.advance(1000);
    const after = state.entities["cover.living_room_blinds"];
    expect(["opening", "open"]).toContain(after?.state ?? "");
    expect(
      typeof after?.attributes.current_position === "number" &&
        after.attributes.current_position > 0,
    ).toBe(true);
  });

  test("a jump past the coarse bound keeps the visitor's holds, like a fresh load at the target", async () => {
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      value: memoryLocalStorage(),
      configurable: true,
    });
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const tapMs = localTime(Date.parse("2026-12-14T12:00:00Z"), zone).midnightMs + 23.5 * 3_600_000;
    const targetMs = tapMs + 6.25 * 3_600_000;
    const lock = "lock.front_door_lock";
    const time = createManualClock(tapMs);
    try {
      await loadDemoHouse({ clock: "live", search: "", time });
      expect(state.entities[lock]?.state).toBe("locked");
      applyDemoServiceCall("lock", "unlock", {}, { entity_id: lock });

      advanceDemoTo(targetMs);
      flush();
      expect(demoModel()?.nowMs).toBe(targetMs);
      expect(demoModel()?.isHeld(lock)).toBe(true);
      expect(state.entities[lock]?.state).toBe("unlocked");
      const jumped = JSON.stringify(demoModel()?.project());

      unloadDemoData();
      time.setNow(targetMs);
      await loadDemoHouse({ clock: "live", search: "", time });
      expect(JSON.stringify(demoModel()?.project())).toBe(jumped);
      expect(state.entities[lock]?.state).toBe("unlocked");

      advanceDemoTo(targetMs + 3_600_000);
      expect(demoModel()?.isHeld(lock)).toBe(false);
    } finally {
      if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  test("a visitor change survives reload until the next boundary", async () => {
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      value: memoryLocalStorage(),
      configurable: true,
    });
    try {
      const time = createManualClock(NOW);
      await loadDemoHouse({ clock: "live", search: "", time });
      applyDemoServiceCall("light", "turn_off", {}, { entity_id: "light.hallway" });
      flush();
      unloadDemoData();
      await loadDemoHouse({ clock: "live", search: "", time });
      expect(state.entities["light.hallway"]?.state).toBe("off");

      await resetDemo();
      expect(globalThis.localStorage.getItem("glasshome.demo.log.v1")).toBeNull();
    } finally {
      if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });
});

function nthWords(k: number): Record<string, string> {
  const poses: Record<string, string> = {};
  for (const [id, words] of Object.entries(DEMO_HOME_STATES)) {
    const word = words[k];
    if (word !== undefined) poses[id] = word;
  }
  return poses;
}

async function misreadPoses(pinned: string, poses: Record<string, string>): Promise<string[]> {
  await loadDemoHouse({ clock: { pinned, seed: 1 }, poses });
  flush();
  const misread = Object.entries(poses)
    .filter(([id, word]) => state.entities[id]?.state !== word)
    .map(([id, word]) => `${pinned} ${id}: ${word} read ${state.entities[id]?.state}`);
  unloadDemoData();
  return misread;
}

describe("posed demo home", () => {
  const NIGHT = "2026-06-21T23:00:00Z";
  afterEach(unloadDemoData);

  test("a posed home shows its poses on first read", async () => {
    await loadDemoHouse({
      clock: { pinned: NIGHT, seed: 1 },
      poses: { "cover.living_room_blinds": "open", "light.garage_ceiling": "on" },
    });
    flush();
    expect(state.entities["cover.living_room_blinds"]?.state).toBe("open");
    expect(state.entities["cover.living_room_blinds"]?.attributes.current_position).toBe(100);
    expect(state.entities["light.garage_ceiling"]?.state).toBe("on");
  });

  test("an unknown word throws with the words it takes", async () => {
    await expect(
      loadDemoHouse({ clock: { pinned: NIGHT, seed: 1 }, poses: { "cover.garage_door": "ajar" } }),
    ).rejects.toThrow('demo: cover.garage_door cannot rest in "ajar"; it takes: open, closed');
  });

  test("an entity that is no device's own, or takes no states, throws", async () => {
    const clock = { pinned: NIGHT, seed: 1 };
    await expect(loadDemoHouse({ clock, poses: { "light.nowhere": "on" } })).rejects.toThrow(
      "demo: no device has light.nowhere",
    );
    await expect(
      loadDemoHouse({ clock, poses: { "sensor.kitchen_kettle_power": "on" } }),
    ).rejects.toThrow("demo: sensor.kitchen_kettle_power takes no states");
  });

  test("posing a plug on moves its power, not the room's motion", async () => {
    const clock = { pinned: NIGHT, seed: 1 };
    await loadDemoHouse({ clock });
    flush();
    const motion = state.entities["binary_sensor.kitchen_motion"]?.state;
    expect(state.entities["switch.kitchen_kettle"]?.state).toBe("off");
    unloadDemoData();

    await loadDemoHouse({ clock, poses: { "switch.kitchen_kettle": "on" } });
    flush();
    expect(state.entities["switch.kitchen_kettle"]?.state).toBe("on");
    expect(Number(state.entities["sensor.kitchen_kettle_power"]?.state)).toBeGreaterThan(0);
    expect(state.entities["binary_sensor.kitchen_motion"]?.state).toBe(motion);
  });

  test("every frozen state reads back as its word, morning, noon and night", async () => {
    const depth = Math.max(...Object.values(DEMO_HOME_STATES).map((words) => words.length));
    const misread: string[] = [];
    for (const pinned of ["2026-06-21T07:00:00Z", "2026-06-21T12:00:00Z", NIGHT]) {
      for (let k = 0; k < depth; k++) misread.push(...(await misreadPoses(pinned, nthWords(k))));
    }
    expect(misread).toEqual([]);
  });

  test("poses need a pinned clock", async () => {
    await expect(
      loadDemoHouse({ clock: "live", search: "", poses: { "light.garage_ceiling": "on" } }),
    ).rejects.toThrow("demo: poses need a pinned clock");
  });
});
