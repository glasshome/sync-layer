import type { Clock, TimerHandle } from "@glasshome/widget-contract/clock";
import { createSignal } from "solid-js";
import { zonedTime } from "./zoned-time";
import { dataSource, onClockChange } from "../core/data-source";

export type DaylightPhase = "day" | "dusk" | "night" | "dawn";

/** `progress` runs 0..1 through the day (sunrise to sunset, or 07:00 to 20:00 on the clock) while it is day, else through the night; absent when the sun gives no rising and setting times. */
export type Daylight = { phase: DaylightPhase; progress?: number };

export type SunReading = {
  state: string;
  elevation?: number;
  rising?: boolean;
  nextRising?: string;
  nextSetting?: string;
};

const CIVIL_TWILIGHT = -6;
const DAY_MS = 86_400_000;
const NIGHT_FROM_HOUR = 20;
const DAY_FROM_HOUR = 7;
const MINUTE_MS = 60_000;

// The sun publishes only the next events, so the last one is taken a day earlier.
function progressFrom(sun: SunReading, now: Date): number | undefined {
  const rise = sun.nextRising ? Date.parse(sun.nextRising) : Number.NaN;
  const set = sun.nextSetting ? Date.parse(sun.nextSetting) : Number.NaN;
  if (!Number.isFinite(rise) || !Number.isFinite(set)) return undefined;
  const [from, to] = sun.state === "above_horizon" ? [rise - DAY_MS, set] : [set - DAY_MS, rise];
  const span = to - from;
  if (span <= 0) return undefined;
  return Math.min(1, Math.max(0, (now.getTime() - from) / span));
}

function sunPhase(sun: SunReading): DaylightPhase {
  if (sun.state === "above_horizon") return "day";
  const twilight = sun.elevation !== undefined && sun.elevation > CIVIL_TWILIGHT;
  if (!twilight) return "night";
  return sun.rising ? "dawn" : "dusk";
}

const DAY_HOURS = NIGHT_FROM_HOUR - DAY_FROM_HOUR;

function clockDaylight(now: Date, timeZone: string | undefined): Daylight {
  const { hour, minute } = zonedTime(now, timeZone);
  const at = hour + minute / 60;
  if (at >= DAY_FROM_HOUR && at < NIGHT_FROM_HOUR) {
    return { phase: "day", progress: (at - DAY_FROM_HOUR) / DAY_HOURS };
  }
  const intoNight = (at - NIGHT_FROM_HOUR + 24) % 24;
  return { phase: "night", progress: intoNight / (24 - DAY_HOURS) };
}

export function daylightFrom(sun: SunReading | undefined, now: Date, timeZone?: string): Daylight {
  if (!sun || (sun.state !== "above_horizon" && sun.state !== "below_horizon")) {
    return clockDaylight(now, timeZone);
  }
  const phase = sunPhase(sun);
  const progress = progressFrom(sun, now);
  return progress === undefined ? { phase } : { phase, progress };
}

// oxlint-disable-next-line solid/ssr-module-state -- one shared minute timer, no request data
const [minute, setMinute] = createSignal(0, { ownedWrite: true });
let holders = 0;
let ticking: { clock: Clock; handle: TimerHandle; unwatch: () => void } | undefined;

function stopTicking() {
  if (!ticking) return;
  ticking.clock.clearInterval(ticking.handle);
  ticking.unwatch();
  ticking = undefined;
}

function startTicking() {
  const clock = dataSource().clock;
  ticking = {
    clock,
    handle: clock.setInterval(() => setMinute((n) => n + 1), MINUTE_MS),
    unwatch: onClockChange(() => {
      stopTicking();
      if (holders > 0) startTicking();
    }),
  };
  // The memo may hold a reading from before anyone held the tick.
  setMinute((n) => n + 1);
}

/** Subscribes to the shared minute tick; the interval runs while any holder remains. */
export function holdMinuteTick(): () => void {
  holders++;
  if (!ticking) startTicking();
  return () => {
    holders--;
    // A reader that reruns on the tick releases and holds again in one turn; the check waits for it.
    if (holders === 0) queueMicrotask(() => holders === 0 && stopTicking());
  };
}

/** Reading it tracks the minute tick. */
export function minuteTick(): number {
  return minute();
}
