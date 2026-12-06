import type { Accessor } from "solid-js";
import { createEffect, createMemo, getOwner, onCleanup, runWithOwner } from "solid-js";
import { registerEntity } from "../connection/subscription-manager";
import { dataSource } from "../core/data-source";
import { state } from "../core/store";
import type { AreaView, ConnectionState } from "../core/types";
import { areaViewEquals, buildAreaView } from "../entities/area-views";
import { homeAssistantAdapter } from "../home-assistant";
import { useAreas, useConnection, useHassConfig } from "../solid/hooks";
import { type Daylight, daylightFrom, holdMinuteTick, minuteTick } from "./daylight";
import { usableZone, type ZonedTime, zonedTime } from "./zoned-time";

export type HomeFacts = {
  timeZone: string;
  units: { length: string; mass: string; temperature: string; volume: string };
  currency: string;
  country: string | null;
  connection: ConnectionState;
  daylight: Daylight;
  areas: readonly AreaView[];
  area(id: string): AreaView | undefined;
  time(value: Date | number | string, timeZone?: string): ZonedTime;
};

export const HOME_DEFAULTS = {
  timeZone: "UTC",
  units: { length: "km", mass: "kg", temperature: "°C", volume: "L" },
  currency: "USD",
  country: null,
} as const;

const SUN = "sun.sun";

/** The home's facts; each field reads its own memo, so a reader wakes only for the facts it reads. */
export function useHome(): Accessor<HomeFacts> {
  const config = useHassConfig();
  const connection = useConnection().status;
  const owner = getOwner();
  let areasMemo: Accessor<AreaView[]> | undefined;
  // Built on the first read, so a reader of the clock or the units never builds the home's area views.
  const areas = () => (areasMemo ??= runWithOwner(owner, () => useAreas()))();
  const oneArea = new Map<string, Accessor<AreaView | undefined>>();
  const areaOf = (id: string) => {
    let memo = oneArea.get(id);
    if (!memo) {
      memo = runWithOwner(owner, () =>
        createMemo(() => (state.areas[id] ? buildAreaView(id) : undefined), {
          equals: areaViewEquals,
        }),
      );
      oneArea.set(id, memo);
    }
    return memo;
  };

  const timeZone = createMemo(() => config()?.time_zone || HOME_DEFAULTS.timeZone);
  const units = createMemo(() => ({ ...HOME_DEFAULTS.units, ...config()?.unit_system }), {
    equals: (a, b) =>
      a.length === b.length &&
      a.mass === b.mass &&
      a.temperature === b.temperature &&
      a.volume === b.volume,
  });
  const currency = createMemo(() => config()?.currency || HOME_DEFAULTS.currency);
  const country = createMemo(() => config()?.country ?? HOME_DEFAULTS.country);

  createEffect(
    () => true,
    () => {
      return registerEntity(SUN);
    },
  );
  const holdWhileRead = () => {
    if (getOwner()) onCleanup(holdMinuteTick());
  };
  const daylight = createMemo<Daylight>(
    () => {
      minuteTick();
      return daylightFrom(
        homeAssistantAdapter.sunReading(state.entities[SUN]),
        new Date(dataSource().clock.now()),
        timeZone(),
      );
    },
    { equals: (a, b) => a.phase === b.phase && a.progress === b.progress },
  );

  const facts: HomeFacts = {
    get timeZone() {
      return timeZone();
    },
    get units() {
      return units();
    },
    get currency() {
      return currency();
    },
    get country() {
      return country();
    },
    get connection() {
      return connection();
    },
    get daylight() {
      holdWhileRead();
      return daylight();
    },
    get areas() {
      return areas();
    },
    area: (id) => areaOf(id)(),
    time: (value, zone) => {
      const moment = new Date(value);
      const at = Number.isNaN(moment.getTime()) ? dataSource().clock.now() : moment;
      return zonedTime(at, usableZone(zone) ?? timeZone());
    },
  };
  return () => facts;
}
