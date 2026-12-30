import { type ZonedTime, zonedTime } from "../../home/zoned-time";

export interface LocalTime {
  hour: number;
  minuteOfDay: number;
  weekday: number;
  dayOfYear: number;
  dateKey: string;
  midnightMs: number;
}

type Parts = ZonedTime;

const DAY_MS = 86_400_000;
let calendarShiftMs = 0;

/** Lives `atMs` as if it were the day `dateKey`: its weekday, season and every draw by date. Instants stay their own. */
export function liveCalendarDay(dateKey: string | undefined, atMs: number, timeZone: string): void {
  calendarShiftMs = 0;
  if (dateKey === undefined) return;
  const daysMs = Date.parse(dateKey) - Date.parse(localTime(atMs, timeZone).dateKey);
  const clockChange = utcOffsetMinutes(atMs, timeZone) - utcOffsetMinutes(atMs + daysMs, timeZone);
  calendarShiftMs = daysMs + clockChange * 60_000;
}

/** The instant whose calendar and sun `ms` lives under. */
export function calendarMs(ms: number): number {
  return ms + calendarShiftMs;
}

// One projection asks every entity about the same few instants; formatToParts is what costs.
const RECENT_LIMIT = 2048;
const recent = new Map<string, Parts>();

function parts(ms: number, timeZone: string): Parts {
  const key = `${timeZone}|${ms}`;
  let p = recent.get(key);
  if (!p) {
    if (recent.size >= RECENT_LIMIT) recent.clear();
    p = zonedTime(ms, timeZone);
    recent.set(key, p);
  }
  return p;
}

export function utcOffsetMinutes(ms: number, timeZone: string): number {
  const p = parts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

export function localTime(ms: number, timeZone: string): LocalTime {
  const p = parts(ms, timeZone);
  const day = parts(calendarMs(ms), timeZone);
  const minuteOfDay = p.hour * 60 + p.minute + p.second / 60;
  const dayUtc = Date.UTC(p.year, p.month - 1, p.day);
  const dateKey = `${day.year}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`;
  const midnightMs = dayUtc - utcOffsetMinutes(dayUtc, timeZone) * 60_000;
  return {
    hour: minuteOfDay / 60,
    minuteOfDay,
    weekday: day.weekday,
    dayOfYear: Math.round((Date.parse(dateKey) - Date.UTC(day.year, 0, 1)) / DAY_MS) + 1,
    dateKey,
    midnightMs,
  };
}
