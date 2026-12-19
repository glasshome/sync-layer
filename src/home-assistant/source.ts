import { systemClock } from "@glasshome/widget-contract/clock";
import { trackCalendarEvents } from "../calendar/track";
import { messageOf, sendCommand } from "../commands/service";
import type { DataSource } from "../core/data-source";
import { privilegedConn } from "../core/privileged-conn";
import type { EntityId } from "../core/types";
import { decodeForecast } from "../core/wire";
import { entityIdHistoryNeedsAttributes } from "../history/constants";
import { trackHistoryLocally, untrackHistoryLocally } from "../history/query";
import {
  normalizeStatisticValue,
  STATISTIC_TYPES,
  type StatisticsPeriod,
  type StatisticValue,
} from "../history/statistics";
import type { EntityHistoryState } from "../history/types";
import { trackForecast } from "../weather/track";
import type { ForecastType, WeatherForecast } from "../weather/types";

const FORECAST_TIMEOUT_MS = 10_000;

interface ForecastEvent {
  type: ForecastType;
  forecast: WeatherForecast[] | null;
}

const history: DataSource["history"] = async (options) => {
  const {
    startTime,
    endTime,
    entityIds = [],
    includeStartTimeState = true,
    significantChangesOnly = true,
    minimalResponse = true,
    noAttributes: noAttributesOverride,
  } = options;

  const startTimeStr = startTime.toISOString();
  const endTimeStr = endTime?.toISOString();

  const noAttributes =
    noAttributesOverride ??
    (entityIds.length === 0
      ? false
      : !entityIds.some((entityId) => entityIdHistoryNeedsAttributes(entityId)));

  const params: {
    type: "history/history_during_period";
    start_time: string;
    end_time?: string;
    entity_ids?: EntityId[];
    minimal_response: boolean;
    no_attributes: boolean;
    include_start_time_state: boolean;
    significant_changes_only: boolean;
  } = {
    type: "history/history_during_period",
    start_time: startTimeStr,
    minimal_response: minimalResponse,
    no_attributes: noAttributes,
    include_start_time_state: includeStartTimeState,
    significant_changes_only: significantChangesOnly,
  };

  if (endTimeStr) {
    params.end_time = endTimeStr;
  }

  if (entityIds.length !== 0) {
    params.entity_ids = entityIds;
  }

  const response = await sendCommand<Record<EntityId, EntityHistoryState[]>>(params);
  return response ?? {};
};

const statistics: DataSource["statistics"] = async (statisticIds, options) => {
  const { startTime, endTime, period } = options;

  const params: {
    type: "recorder/statistics_during_period";
    start_time: string;
    end_time?: string;
    statistic_ids: string[];
    period: StatisticsPeriod;
    types: readonly string[];
  } = {
    type: "recorder/statistics_during_period",
    start_time: startTime.toISOString(),
    statistic_ids: statisticIds,
    period,
    types: STATISTIC_TYPES,
  };

  if (endTime) {
    params.end_time = endTime.toISOString();
  }

  const result: Record<string, StatisticValue[]> = {};
  // Seed every requested id so missing ids surface as empty arrays.
  for (const id of statisticIds) {
    result[id] = [];
  }

  const connection = privilegedConn();
  if (!connection) return result;

  const response =
    await connection.sendMessagePromise<Record<string, Array<Record<string, unknown>>>>(params);

  if (response && typeof response === "object") {
    for (const [id, buckets] of Object.entries(response)) {
      result[id] = Array.isArray(buckets) ? buckets.map(normalizeStatisticValue) : [];
    }
  }

  return result;
};

const forecast: DataSource["forecast"] = (entityId, type) => {
  const conn = privilegedConn();
  if (!conn) {
    return Promise.reject(new Error("Not connected"));
  }

  return new Promise<WeatherForecast[]>((resolve, reject) => {
    let resolved = false;
    let unsubscribe: (() => Promise<void>) | null = null;

    const timeout = setTimeout(() => {
      if (!resolved && unsubscribe) {
        resolved = true;
        unsubscribe()
          .then(() => reject(new Error("Forecast subscription timeout")))
          .catch(() => reject(new Error("Forecast subscription timeout")));
      }
    }, FORECAST_TIMEOUT_MS);

    conn
      .subscribeMessage<ForecastEvent>(
        (event: ForecastEvent) => {
          if (resolved) return;
          if (event && typeof event === "object" && "forecast" in event) {
            resolved = true;
            clearTimeout(timeout);
            const forecastArray = decodeForecast(event) ?? [];
            if (unsubscribe) {
              unsubscribe()
                .then(() => resolve(forecastArray))
                .catch(() => resolve(forecastArray));
            } else {
              resolve(forecastArray);
            }
          }
        },
        {
          type: "weather/subscribe_forecast",
          entity_id: entityId,
          forecast_type: type === "twice_daily" ? "twice_daily" : type,
        },
      )
      .then((unsubFn) => {
        unsubscribe = unsubFn;
      })
      .catch((error) => {
        resolved = true;
        clearTimeout(timeout);
        reject(error);
      });
  });
};

const callService: DataSource["callService"] = async (
  domain,
  service,
  serviceData = {},
  target = {},
) => {
  const connection = privilegedConn();
  if (!connection) throw new Error("Not connected");

  try {
    await connection.sendMessagePromise({
      type: "call_service",
      domain,
      service,
      service_data: serviceData,
      target,
    });
  } catch (error) {
    throw new Error(`Service call failed: ${messageOf(error)}`);
  }
};

const stream: DataSource["stream"] = async (entityId, format) => {
  if (!privilegedConn()) return null;

  const response = await sendCommand<{ url: string }>({
    type: "camera/stream",
    entity_id: entityId,
    format,
  });

  return response?.url ?? null;
};

export const homeAssistantSource: DataSource = {
  history,
  statistics,
  forecast,
  trackForecast,
  trackCalendar: trackCalendarEvents,
  trackHistory: trackHistoryLocally,
  untrackHistory: untrackHistoryLocally,
  callService,
  stream,
  clock: systemClock,
};
