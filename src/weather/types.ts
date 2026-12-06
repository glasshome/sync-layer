/**
 * Weather Types
 *
 * Type definitions for weather forecast data.
 *
 * @packageDocumentation
 */

import type { EntityId } from "../core/types";

// ============================================
// FORECAST TYPES
// ============================================

/**
 * Forecast type
 * Supported forecast types from Home Assistant Weather API
 */
export type ForecastType = "hourly" | "daily" | "twice_daily";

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
  condition?: string;
  /** Pressure (in unit system) */
  pressure?: number;
  /** Cloud coverage (0-100) */
  cloud_coverage?: number;
  /** UV index */
  uv_index?: number;
  /** Additional forecast data */
  // oxlint-disable-next-line typescript/no-explicit-any -- Home Assistant attributes are open; widgets read them only through widget-sdk/hass
  [key: string]: any;
}

/**
 * Weather forecast data for a single type
 */
export interface WeatherForecastData {
  /** Entity ID */
  entityId: EntityId;
  /** Forecast type */
  type: ForecastType;
  /** Forecast entries */
  forecast: WeatherForecast[];
  /** Loading state */
  loading: boolean;
  /** Error if any */
  error: Error | null;
  /** Last fetched timestamp */
  lastFetched: number | null;
}

/**
 * Weather forecast data for multiple types
 */
export interface WeatherForecastsData {
  /** Entity ID */
  entityId: EntityId;
  /** Forecast data by type */
  forecasts: Partial<Record<ForecastType, WeatherForecast[]>>;
  /** Loading states by type */
  loading: Partial<Record<ForecastType, boolean>>;
  /** Errors by type */
  errors: Partial<Record<ForecastType, Error | null>>;
  /** Last fetched timestamps by type */
  lastFetched: Partial<Record<ForecastType, number | null>>;
}
