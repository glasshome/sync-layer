import { CONDITIONS, type Condition } from "@glasshome/widget-contract";

/**
 * Weather forecast entry
 * Represents a single forecast point from Home Assistant
 */
export interface WeatherForecast {
  /** Forecast datetime (ISO 8601) */
  datetime: string;
  /** Temperature (in unit system) */
  temperature?: number;
  /** Temperature low (for daily forecasts) */
  temp_low?: number;
  /** Temperature high (for daily forecasts) */
  temp_high?: number;
  /** Humidity percentage */
  humidity?: number;
  /** Wind bearing (degrees) */
  wind_bearing?: number;
  /** Wind speed (in unit system) */
  wind_speed?: number;
  /** Precipitation probability (0-100) */
  precipitation?: number;
  /** Precipitation amount (in unit system) */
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

const NUMBER_KEYS = [
  "temperature",
  "temp_low",
  "temp_high",
  "humidity",
  "wind_bearing",
  "wind_speed",
  "precipitation",
  "precipitation_probability",
  "pressure",
  "cloud_coverage",
  "uv_index",
] as const;

export const isCondition = (word: unknown): word is Condition =>
  typeof word === "string" && (CONDITIONS as readonly string[]).includes(word);

/** Keeps the thirteen listed keys of a forecast row; an unknown condition word reads as absent. */
export function closeForecast(
  row: { datetime: string } & Record<string, unknown>,
): WeatherForecast {
  const out: WeatherForecast = { datetime: row.datetime };
  for (const key of NUMBER_KEYS) {
    const value = row[key];
    if (typeof value === "number") out[key] = value;
  }
  if (isCondition(row.condition)) out.condition = row.condition;
  return out;
}
