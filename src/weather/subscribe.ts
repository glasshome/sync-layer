import { type Clock, systemClock } from "@glasshome/widget-contract/clock";
import type { HaLink } from "../core/store";
import type { EntityId } from "../core/types";
import { decodeDaysFromHalves, decodeForecast } from "../core/wire";
import type { ForecastType, WeatherForecast } from "./types";

type Unsubscribe = () => Promise<void>;

const FORECAST_TIMEOUT_MS = 10_000;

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

/** One forecast, its subscription closed whether it answered, was refused, timed out or was accepted too late. */
export function fetchForecastOnce(
  conn: HaLink,
  entityId: EntityId,
  type: ForecastType,
  clock: Clock = systemClock,
): Promise<WeatherForecast[]> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let close: Unsubscribe | null = null;
    const closeQuietly = () => close?.().catch(() => {}) ?? Promise.resolve();
    const settle = (answer: () => void) => {
      if (settled) return;
      settled = true;
      clock.clearTimeout(timeout);
      void closeQuietly().then(answer);
    };
    const timeout = clock.setTimeout(
      () => settle(() => reject(new Error("Forecast subscription timeout"))),
      FORECAST_TIMEOUT_MS,
    );
    subscribeForecast(conn, entityId, type, (rows) => settle(() => resolve(rows ?? []))).then(
      (unsubscribe) => {
        close = unsubscribe;
        if (settled) void closeQuietly();
      },
      (refused) => settle(() => reject(refused)),
    );
  });
}
