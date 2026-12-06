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

// ============================================
// CONNECTION MANAGEMENT
// ============================================

export { getConnectionState, isConnected } from "./connection/manager";
export type { SyncLayerConnection } from "./connection/types";

// ============================================
// QUERY API
// ============================================

export { area, areas } from "./query/area-builder";
export { entities, entity } from "./query/builder";
export { entitiesByAreaAndDomain, entitiesWhere, searchEntities } from "./query/helpers";
export type {
  AreaQueryBuilder,
  EntitiesQueryBuilder,
  EntityQueryBuilder,
  UnsubscribeFunc,
} from "./query/types";

// ============================================
// COMMANDS
// ============================================

export {
  batchEntityUpdates,
  batchServiceCalls,
  callService,
  sendCommand,
  toggle,
  turnOff,
  turnOn,
  updateEntity,
} from "./commands/service";

export type {
  CommandOptions,
  CommandResult,
  EntityUpdateFields,
  ServiceCallContext,
  ServiceTarget,
} from "./commands/types";

// ============================================
// TYPES
// ============================================

export type {
  AreaId,
  AreaView,
  ConnectionState,
  DeviceId,
  DeviceView,
  EntityDomain,
  EntityId,
  EntityView,
  HassEntity,
} from "./core/types";
export { extractDomain } from "./core/types";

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

// ============================================
// RE-EXPORT COMMON HA-TYPES
// ============================================

export type {
  CallServiceRequest,
  CoreEventType,
  Domain,
  EntityCategory,
  EntityRegistryEntry,
  EventStateChangedData,
  HAEvent,
  HassConfig,
  HassUnitSystem,
  RegistryEntryDisabler,
  RegistryEntryHider,
  ServiceCall,
  ServiceName,
  WsCommandType,
  WsResult,
} from "@glasshome/ha-types";

// ============================================
// UTILITIES
// ============================================

export { fetchStream, fetchStreamData } from "./camera/fetch";
export { getStream, refreshStream } from "./camera/query";
export { fetchEnergyPreferences } from "./energy/prefs";
export { hassMediaUrl } from "./media/url";
export type { EnergyDeviceConsumption, EnergyPreferences, EnergySource } from "./energy/prefs";
export type {
  CameraStream,
  CameraStreamData,
  CameraStreams,
  EntityStreamQueryOptions,
  StreamFormat,
  StreamQueryOptions,
  StreamResult,
} from "./camera/types";
export { getWebRtcClientConfig, sendWebRtcCandidate, startWebRtcSession } from "./camera/webrtc";
export { buildAreaView, buildDeviceView, getAreaView, getAreaViews } from "./entities/area-views";
export {
  buildEntityView,
  entityViewEquals,
  getAllEntityViews,
  getEntityView,
  getEntityViews,
} from "./entities/views";
export {
  DOMAINS_USE_LAST_UPDATED,
  entityIdHistoryNeedsAttributes,
  LINE_ATTRIBUTES_TO_KEEP,
  NEED_ATTRIBUTE_DOMAINS,
} from "./history/constants";
export { fetchEntityHistory, fetchHistory } from "./history/fetch";
export {
  appendHistoryPoint,
  bulkAppendHistoryPoints,
  historyStateToTimeline,
  MAX_HISTORY_POINTS,
} from "./history/points";
export type { HistoryPoint } from "./history/points";
export { isHistoryTracked, trackEntityHistory, untrackEntityHistory } from "./history/query";
export { fetchStatisticsDuringPeriod, normalizeStatisticTime } from "./history/statistics";
export type {
  StatisticsPeriod,
  StatisticsQueryOptions,
  StatisticValue,
} from "./history/statistics";
export type {
  EntityHistoryData,
  EntityHistoryQueryOptions,
  EntityHistoryResult,
  EntityHistoryState,
  HistoryData,
  HistoryQueryOptions,
  HistoryResult,
  HistoryStates,
  TimelineState,
} from "./history/types";
export { fetchForecast, fetchForecastData, fetchForecasts } from "./weather/fetch";
export type { CalendarEvent, CalendarEventsData, CalendarWindowOptions } from "./calendar/types";
export { getForecast, getForecasts, refreshForecast, refreshForecasts } from "./weather/query";
export type {
  EntityForecastQueryOptions,
  ForecastQueryOptions,
  ForecastResult,
  ForecastsResult,
  ForecastType,
  WeatherForecast,
  WeatherForecastData,
  WeatherForecasts,
  WeatherForecastsData,
} from "./weather/types";

// ============================================
// DEMO MODE
// ============================================

export { isDemoMode } from "./demo/demo-provider";
export type { DemoClockOption, DemoHouseOptions } from "./demo/demo-provider";

// ============================================
// VERSION
// ============================================

export const VERSION = "0.2.1";
