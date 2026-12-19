import type { HassConfig } from "@glasshome/ha-types";
import { createManualClock } from "@glasshome/widget-contract/clock";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createRenderEffect, createRoot, flush } from "solid-js";
import { installDataSource } from "../core/data-source";
import { resetStore, setState } from "../core/store";
import type { HassEntity } from "../core/types";
import { type HomeFacts, HOME_DEFAULTS, useHome } from "./use-home";

const clock = createManualClock(new Date(2026, 5, 15, 23, 0).getTime());
let uninstall: () => void;
let disposeRoot: (() => void) | undefined;

const config = (overrides: Record<string, unknown>) =>
  ({
    unit_system: { length: "km", mass: "kg", temperature: "°C", volume: "L" },
    time_zone: "UTC",
    currency: "USD",
    country: null,
    language: "en",
    version: "2026.12",
    ...overrides,
  }) as unknown as HassConfig;

const row = (id: string, state: string, attributes: Record<string, unknown>): HassEntity =>
  ({
    entity_id: id,
    state,
    attributes,
    last_changed: "2026-06-15T00:00:00Z",
    last_updated: "2026-06-15T00:00:00Z",
    context: { id: "c", parent_id: null, user_id: null },
  }) as HassEntity;

const areaRow = (id: string, name: string) => ({
  area_id: id,
  name,
  aliases: [],
  floor_id: null,
  icon: null,
  labels: [],
  picture: null,
  humidity_entity_id: null,
  temperature_entity_id: null,
  created_at: 0,
  modified_at: 0,
});

function seed(parts: {
  config?: Record<string, unknown>;
  entities?: Record<string, HassEntity>;
  areas?: Record<string, ReturnType<typeof areaRow>>;
  connectionState?: "connected" | "disconnected";
}) {
  setState((draft) => {
    if (parts.config) draft.config = config(parts.config);
    if (parts.entities) Object.assign(draft.entities, parts.entities);
    if (parts.areas) Object.assign(draft.areas, parts.areas);
    if (parts.connectionState) draft.connectionState = parts.connectionState;
  });
  flush();
}

function home() {
  return createRoot((dispose) => {
    disposeRoot = dispose;
    const accessor = useHome();
    flush();
    return accessor;
  });
}

function watchDaylight(facts: () => HomeFacts) {
  let latest: HomeFacts["daylight"] | undefined;
  createRoot((dispose) => {
    const previous = disposeRoot;
    disposeRoot = () => {
      previous?.();
      dispose();
    };
    createRenderEffect(
      () => facts().daylight,
      (value) => {
        latest = value;
      },
    );
  });
  flush();
  return () => latest;
}

beforeEach(() => {
  clock.setNow(new Date(2026, 5, 15, 23, 0).getTime());
  uninstall = installDataSource({ clock });
});

afterEach(async () => {
  disposeRoot?.();
  disposeRoot = undefined;
  await Promise.resolve();
  uninstall();
  resetStore();
  flush();
});

describe("useHome", () => {
  test("with no config the facts are the defaults", () => {
    expect(home()()).toMatchObject(HOME_DEFAULTS);
  });

  test("config keys read in GlassHome words", () => {
    seed({
      config: {
        time_zone: "Europe/Berlin",
        unit_system: { length: "km", mass: "kg", temperature: "°F", volume: "L" },
        currency: "EUR",
      },
    });
    expect(home()()).toMatchObject({
      timeZone: "Europe/Berlin",
      units: { temperature: "°F" },
      currency: "EUR",
    });
  });

  test("without sun.sun the clock gives the phase and the minute tick moves it", async () => {
    const daylight = watchDaylight(home());
    expect(daylight()).toEqual({ phase: "night", progress: expect.any(Number) });
    const before = daylight()?.progress ?? 0;
    await clock.advance(60_000);
    flush();
    expect(daylight()?.progress).toBeGreaterThan(before);
    await clock.advance(8 * 3_600_000);
    flush();
    expect(daylight()?.phase).toBe("day");
  });

  test("sun.sun in the store gives the phase", () => {
    seed({
      entities: {
        "sun.sun": row("sun.sun", "above_horizon", {
          elevation: 30,
          next_rising: "2026-06-16T03:00:00Z",
          next_setting: "2026-06-15T19:00:00Z",
        }),
      },
    });
    expect(home()().daylight).toEqual({ phase: "day", progress: expect.any(Number) });
  });

  test("progress moves on the minute tick between sun readings", async () => {
    // A setting a day out keeps the manual clock inside the span in every time zone.
    seed({
      entities: {
        "sun.sun": row("sun.sun", "above_horizon", {
          elevation: 30,
          next_rising: "2026-06-16T03:00:00Z",
          next_setting: "2026-06-16T19:00:00Z",
        }),
      },
    });
    const daylight = watchDaylight(home());
    const before = daylight()?.progress ?? 0;
    await clock.advance(30 * 60_000);
    flush();
    expect(daylight()?.progress).toBeGreaterThan(before);
  });

  test("a reader of other facts starts no timer, and daylight's reader stops it on disposal", async () => {
    const facts = home();
    createRoot((dispose) => {
      const previous = disposeRoot;
      disposeRoot = () => {
        previous?.();
        dispose();
      };
      createRenderEffect(
        () => [facts().timeZone, facts().units, facts().currency, facts().connection],
        () => {},
      );
    });
    flush();
    expect(clock.pending()).toBe(0);
    watchDaylight(facts);
    expect(clock.pending()).toBe(1);
    disposeRoot?.();
    disposeRoot = undefined;
    await Promise.resolve();
    expect(clock.pending()).toBe(0);
  });

  test("a first read long after the home was made sees the clock now", async () => {
    const facts = home();
    expect(facts().daylight).toEqual({ phase: "night", progress: expect.any(Number) });
    clock.setNow(new Date(2026, 5, 16, 10, 0).getTime());
    expect(watchDaylight(facts)()?.phase).toBe("day");
  });

  test("a clock installed while a reader holds the tick takes the interval over", async () => {
    watchDaylight(home());
    const other = createManualClock(new Date(2026, 5, 15, 10, 0).getTime());
    const remove = installDataSource({ clock: other });
    flush();
    expect(clock.pending()).toBe(0);
    expect(other.pending()).toBe(1);
    remove();
    flush();
    expect(other.pending()).toBe(0);
    expect(clock.pending()).toBe(1);
  });

  test("readers coming and going leave no timer behind", async () => {
    const facts = home();
    for (let i = 0; i < 40; i++) {
      const dispose = createRoot((stop) => {
        createRenderEffect(
          () => facts().daylight,
          () => {},
        );
        return stop;
      });
      flush();
      if (i % 2 === 0) dispose();
      else {
        expect(clock.pending()).toBe(1);
        dispose();
      }
    }
    await Promise.resolve();
    expect(clock.pending()).toBe(0);
  });

  test("a partial unit system keeps the default for what is missing", () => {
    seed({ config: { unit_system: { temperature: "°F" } } });
    expect(home()().units).toEqual({ ...HOME_DEFAULTS.units, temperature: "°F" });
  });

  test("the clock phase reads the hour in the home's zone", () => {
    seed({ config: { time_zone: "Asia/Tokyo" } });
    expect(watchDaylight(home())()).toEqual({ phase: "day", progress: expect.any(Number) });
  });

  test("time of an unparseable value reads the clock's now", () => {
    const facts = home();
    expect(facts().time("not a date")).toEqual(facts().time(clock.now()));
    expect(facts().time(Number.NaN).year).toBe(2026);
  });

  test("areas and area(id) read one list", () => {
    seed({ areas: { porch: areaRow("porch", "Porch") } });
    const facts = home();
    expect(facts().areas.map((a) => a.id)).toEqual(["porch"]);
    expect(facts().area("porch")?.name).toBe("Porch");
    expect(facts().area("attic")).toBeUndefined();
  });

  test("time reads the home's zone unless given one", () => {
    seed({ config: { time_zone: "Europe/Berlin" } });
    const moment = Date.UTC(2026, 10, 2, 23, 30);
    const facts = home();
    expect(facts().time(moment)).toMatchObject({ day: 3, hour: 0, minute: 30 });
    expect(facts().time(new Date(moment).toISOString(), "America/New_York").hour).toBe(18);
    expect(facts().time(moment, "Not/AZone").hour).toBe(0);
  });

  test("a time zone reader does not rerun when the connection changes", () => {
    const facts = home();
    let runs = 0;
    createRoot((dispose) => {
      const previous = disposeRoot;
      disposeRoot = () => {
        previous?.();
        dispose();
      };
      createRenderEffect(
        () => facts().timeZone,
        () => {
          runs++;
        },
      );
    });
    flush();
    seed({ connectionState: "disconnected" });
    expect(facts().connection).toBe("disconnected");
    expect(runs).toBe(1);
  });
});
