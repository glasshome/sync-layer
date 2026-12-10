export type ZonedTime = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 to 6, from Sunday. */
  weekday: number;
};

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const zones = new Map<string, boolean>();
const formatters = new Map<string, Intl.DateTimeFormat>();

export function usableZone(zone: string | undefined): string | undefined {
  if (!zone) return undefined;
  let ok = zones.get(zone);
  if (ok === undefined) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: zone });
      ok = true;
    } catch {
      ok = false;
    }
    zones.set(zone, ok);
  }
  return ok ? zone : undefined;
}

function formatterIn(zone: string | undefined): Intl.DateTimeFormat {
  const key = zone ?? "";
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
      ...(zone && { timeZone: zone }),
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

function deviceTime(value: Date | number): ZonedTime {
  const at = new Date(value);
  return {
    year: at.getFullYear(),
    month: at.getMonth() + 1,
    day: at.getDate(),
    hour: at.getHours(),
    minute: at.getMinutes(),
    second: at.getSeconds(),
    weekday: at.getDay(),
  };
}

/** The wall-clock numbers of `value` in `timeZone`; an empty or unknown zone, or a formatter that answers nothing, reads the device's. */
export function zonedTime(value: Date | number, timeZone?: string): ZonedTime {
  const parts: Intl.DateTimeFormatPart[] | undefined = formatterIn(
    usableZone(timeZone),
  ).formatToParts(value);
  // A sealed realm's host can refuse an Intl call; the formatter then answers undefined.
  if (!Array.isArray(parts)) return deviceTime(value);
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: Number(read("month")),
    day: Number(read("day")),
    hour: Number(read("hour")),
    minute: Number(read("minute")),
    second: Number(read("second")),
    weekday: WEEKDAYS[read("weekday")] ?? 0,
  };
}
