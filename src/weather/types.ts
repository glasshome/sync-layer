/**
 * Weather Types
 *
 * Type definitions for weather forecast data.
 *
 * @packageDocumentation
 */

import type { EntityId, WatchError } from "../core/types";

// ============================================
// FORECAST TYPES
// ============================================

/**
 * Forecast type
 * Supported forecast types from Home Assistant Weather API
 */
export type ForecastType = "hourly" | "daily" | "twice_daily";

import type { WeatherForecast } from "../home-assistant/forecast";

export type { WeatherForecast };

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
  errors: Partial<Record<ForecastType, WatchError | null>>;
  /** Last fetched timestamps by type */
  lastFetched: Partial<Record<ForecastType, number | null>>;
}
