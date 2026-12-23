import type { HaLink } from "../core/store";
import type { EntityId } from "../core/types";
import { decodeDaysFromHalves, decodeForecast } from "../core/wire";
import type { ForecastType, WeatherForecast } from "./types";

type Unsubscribe = () => Promise<void>;

/** Home Assistant pushes the current forecast, then every new one; null is a push nobody can read. */
export async function subscribeForecast(
  conn: HaLink,
  entityId: EntityId,
  type: ForecastType,
  onForecast: (forecast: WeatherForecast[] | null) => void,
): Promise<Unsubscribe> {
  const subscribe = (asked: ForecastType, decode: typeof decodeForecast) =>
    conn.subscribeMessage<unknown>((message) => onForecast(decode(message)), {
      type: "weather/subscribe_forecast",
      entity_id: entityId,
      forecast_type: asked,
    });

  if (type !== "daily") return subscribe(type, decodeForecast);
  try {
    return await subscribe("daily", decodeForecast);
  } catch (refused) {
    // The US National Weather Service offers day and night halves only.
    return subscribe("twice_daily", decodeDaysFromHalves).catch(() => {
      throw refused;
    });
  }
}
