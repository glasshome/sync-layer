/**
 * @glasshome/sync-layer
 *
 * Type-safe, reactive state synchronization layer for Home Assistant
 * Uses SolidJS createStore for reactive state management.
 *
 * Types only. Host lifecycle lives on ./host, hooks on ./solid, the realm's reads on ./guest.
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

export type { CalendarEvent, CalendarEventsData, CalendarWindowOptions } from "./calendar/types";
export type { ForecastType, WeatherForecast } from "./weather/types";
