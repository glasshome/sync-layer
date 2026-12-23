import type { HassForecast } from "@glasshome/ha-types";
import { CONDITIONS, type Condition } from "@glasshome/widget-contract";
import { bearing, num } from "./attributes";

/**
 * Weather forecast entry
 * Represents a single forecast point from Home Assistant
 */
export interface WeatherForecast {
  /** Forecast datetime (ISO 8601) */
  datetime: string;
  /** Temperature (in unit system); a daily row's high */
  temperature?: number;
  /** Temperature low (for daily forecasts) */
  temp_low?: number;
  // major: M-sync-layer-temp-high
  /** @deprecated Never filled. Read `temperature`, which is the high on a daily row. */
  temp_high?: number;
  /** Humidity percentage */
  humidity?: number;
  /** Wind bearing (degrees) */
  wind_bearing?: number;
  /** Wind speed (in unit system) */
  wind_speed?: number;
  /** Precipitation amount (in unit system) */
  precipitation?: number;
  /** Precipitation probability (0-100) */
  precipitation_probability?: number;
  /** Condition (e.g., "sunny", "cloudy", "rainy") */
  condition?: Condition;
  /** Pressure (in unit system) */
  pressure?: number;
  /** Cloud coverage (0-100) */
  cloud_coverage?: number;
  /** UV index */
  uv_index?: number;
}

/** Every key Home Assistant sends in a forecast row, with the field it fills; null is a key nobody reads. */
const FIELD_OF = {
  datetime: "datetime",
  condition: "condition",
  temperature: "temperature",
  templow: "temp_low",
  apparent_temperature: null,
  dew_point: null,
  humidity: "humidity",
  precipitation: "precipitation",
  precipitation_probability: "precipitation_probability",
  pressure: "pressure",
  wind_bearing: "wind_bearing",
  wind_speed: "wind_speed",
  wind_gust_speed: null,
  cloud_coverage: "cloud_coverage",
  uv_index: "uv_index",
  is_daytime: null,
} as const satisfies Record<keyof HassForecast, keyof WeatherForecast | null>;

export const isCondition = (word: unknown): word is Condition =>
  typeof word === "string" && (CONDITIONS as readonly string[]).includes(word);

/** A reading that is null, or no number, is absent; so is an unknown condition word. */
export function closeForecast(row: HassForecast): WeatherForecast {
  const out: WeatherForecast = { datetime: row.datetime };
  for (const key of Object.keys(FIELD_OF) as (keyof HassForecast)[]) {
    const field = FIELD_OF[key];
    if (field === null || field === "datetime" || field === "condition") continue;
    const value = field === "wind_bearing" ? bearing(row[key]) : num(row[key]);
    if (value !== undefined) out[field] = value;
  }
  if (isCondition(row.condition)) out.condition = row.condition;
  return out;
}

/** A day takes its low from the night that follows it, and the higher rain chance of the two, where Home Assistant sends the two as separate rows. */
export function daysFromHalves(rows: HassForecast[]): HassForecast[] {
  const lowOf = (night: HassForecast) => night.templow ?? night.temperature;
  const wetter = (day: HassForecast, night: HassForecast) => {
    const chances = [day, night].map((row) => num(row.precipitation_probability) ?? -1);
    const chance = Math.max(...chances);
    return chance < 0 ? null : chance;
  };
  const dateOf = (row: HassForecast) => row.datetime.slice(0, "2026-12-23".length);
  const days: HassForecast[] = [];
  rows.forEach((row, i) => {
    const next = rows[i + 1];
    if (row.is_daytime !== false) {
      const night = next?.is_daytime === false ? next : undefined;
      days.push(
        night
          ? { ...row, templow: lowOf(night), precipitation_probability: wetter(row, night) }
          : row,
      );
      return;
    }
    const isTonight = i === 0 && (!next || dateOf(next) !== dateOf(row));
    if (isTonight) days.push({ ...row, temperature: null, templow: lowOf(row) });
  });
  return days;
}
