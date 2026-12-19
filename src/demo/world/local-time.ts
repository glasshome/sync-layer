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
  const minuteOfDay = p.hour * 60 + p.minute + p.second / 60;
  const startOfYear = Date.UTC(p.year, 0, 1);
  const dayUtc = Date.UTC(p.year, p.month - 1, p.day);
  const dateKey = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  const midnightMs = dayUtc - utcOffsetMinutes(dayUtc, timeZone) * 60_000;
  return {
    hour: minuteOfDay / 60,
    minuteOfDay,
    weekday: p.weekday,
    dayOfYear: Math.round((dayUtc - startOfYear) / 86_400_000) + 1,
    dateKey,
    midnightMs,
  };
}
