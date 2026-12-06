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
