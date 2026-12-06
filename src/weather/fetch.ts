/**
 * Weather Forecast Fetching
 *
 * @packageDocumentation
 */

import { dataSource } from "../core/data-source";
import type { EntityId, WatchError } from "../core/types";
import { watchError } from "../core/watch-error";
import type { ForecastType, WeatherForecast, WeatherForecastsData } from "./types";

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
  const errors: Partial<Record<ForecastType, WatchError | null>> = {};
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
      errors[type] = watchError(error);
      forecasts[type] = [];
      loading[type] = false;
      lastFetched[type] = null;
    }
  });

  await Promise.all(fetchPromises);

  return { entityId, forecasts, loading, errors, lastFetched };
}
