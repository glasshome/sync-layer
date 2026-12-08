/**
 * @glasshome/sync-layer
 *
 * Type-safe, reactive state synchronization layer for Home Assistant
 * Uses SolidJS createStore for reactive state management.
 *
 * Widget-reachable surface. Host lifecycle lives on ./host, hooks on ./solid.
 *
 * @packageDocumentation
 */

export type {
  AreaId,
  AreaView,
  ConnectionState,
  DeviceId,
  DeviceView,
  EntityDomain,
  EntityId,
  EntityList,
  EntityRef,
  EntityView,
  KindEntityView,
  OtherEntityView,
  WatchError,
} from "./core/types";

export { hassMediaUrl } from "./home-assistant/media-url";
export { getEntityView } from "./entities/views";
export type { EntityHistoryData, EntityHistoryState } from "./history/types";
export { historyStateToTimeline } from "./history/points";
export type { StatisticValue } from "./history/statistics";
export type { CalendarEvent, CalendarEventsData, CalendarWindowOptions } from "./calendar/types";
export { fetchForecast } from "./weather/fetch";
export type { ForecastType, WeatherForecast } from "./weather/types";
