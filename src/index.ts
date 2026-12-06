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

// ============================================
// STORE ACCESS
// ============================================

// `state` only. The host serves this entry to every widget bundle through its
// import map, so each export here is reachable by untrusted widget code:
// `setState` would be an arbitrary write to the store the whole dashboard
// renders from, and `resetStore` would wipe it. Neither has ever had a consumer
// outside this package (swept 2026-08-09) — they were public by habit. The live
// connection left this object entirely; see ./core/privileged-conn.
//
// `state` stays exported because dash reads it directly (widget-slot,
// dashboard-header). That still exposes whole-home entity reads to widgets,
// which is narrower than control but not nothing; closing it needs a read-only
// projection and is tracked on finding 46.
export { state } from "./core/store";

export { hassMediaUrl } from "./home-assistant/media-url";
export { getEntityView } from "./entities/views";
export type { EntityHistoryData, EntityHistoryState } from "./history/types";
export { historyStateToTimeline } from "./history/points";
export { trackEntityHistory, untrackEntityHistory } from "./history/query";
export type { StatisticValue } from "./history/statistics";
export type { CalendarEvent, CalendarEventsData, CalendarWindowOptions } from "./calendar/types";
export { fetchForecast } from "./weather/fetch";
export { getForecasts } from "./weather/query";
export type { ForecastType, WeatherForecast } from "./weather/types";
