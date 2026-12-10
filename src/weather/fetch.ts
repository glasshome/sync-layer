/**
 * Weather Forecast Fetching
 *
 * @packageDocumentation
 */

import { dataSource } from "../core/data-source";
import type { EntityId } from "../core/types";
import type { ForecastType, WeatherForecast } from "./types";

/**
 * Fetch forecast for a single entity and type
 */
export function fetchForecast(entityId: EntityId, type: ForecastType): Promise<WeatherForecast[]> {
  return dataSource().forecast(entityId, type);
}
