/**
 * Weather Forecast Fetching
 *
 * @packageDocumentation
 */

import { dataSource } from "../core/data-source";
import type { EntityId } from "../core/types";
import type {
  ForecastType,
  WeatherForecast,
  WeatherForecastData,
  WeatherForecastsData,
} from "./types";

/**
 * Fetch forecast for a single entity and type
 */
export function fetchForecast(entityId: EntityId, type: ForecastType): Promise<WeatherForecast[]> {
  return dataSource().forecast(entityId, type);
}

/**
 * Fetch forecasts for a single entity and multiple types
 */
export async function fetchForecasts(
  entityId: EntityId,
  types: ForecastType[],
): Promise<WeatherForecastsData> {
  const forecasts: Partial<Record<ForecastType, WeatherForecast[]>> = {};
  const loading: Partial<Record<ForecastType, boolean>> = {};
  const errors: Partial<Record<ForecastType, Error | null>> = {};
  const lastFetched: Partial<Record<ForecastType, number | null>> = {};

  const fetchPromises = types.map(async (type) => {
    loading[type] = true;
    errors[type] = null;
    try {
      const forecast = await fetchForecast(entityId, type);
      forecasts[type] = forecast;
      lastFetched[type] = Date.now();
      loading[type] = false;
    } catch (error) {
      errors[type] = error instanceof Error ? error : new Error(String(error));
      forecasts[type] = [];
      loading[type] = false;
      lastFetched[type] = null;
    }
  });

  await Promise.all(fetchPromises);

  return { entityId, forecasts, loading, errors, lastFetched };
}

/**
 * Fetch forecast data with error handling
 */
export async function fetchForecastData(
  entityId: EntityId,
  type: ForecastType,
): Promise<WeatherForecastData> {
  try {
    const forecast = await fetchForecast(entityId, type);
    return {
      entityId,
      type,
      forecast,
      loading: false,
      error: null,
      lastFetched: Date.now(),
    };
  } catch (error) {
    return {
      entityId,
      type,
      forecast: [],
      loading: false,
      error: error instanceof Error ? error : new Error(String(error)),
      lastFetched: null,
    };
  }
}
