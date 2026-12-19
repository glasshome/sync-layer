/**
 * SolidJS Adapter for @glasshome/sync-layer
 *
 * Thin reactive layer over the native SolidJS store.
 * Import from `@glasshome/sync-layer/solid`.
 *
 * @packageDocumentation
 */

// ============================================
// HOOKS
// ============================================

export {
  useArea,
  useAreas,
  useCalendarEvents,
  useConnection,
  useEntities,
  useEntity,
  useForecast,
  useHassConfig,
} from "./hooks";
export { useHome } from "../home/use-home";
export type { HomeFacts } from "../home/use-home";
export type { Daylight, DaylightPhase } from "../home/daylight";
export type { ZonedTime } from "../home/zoned-time";
export { useHistory } from "./history-hook";
export type { EntityQuery, EntityTarget, StatisticsResource } from "./hooks";
export type { HistoryEvery, HistoryView, HistoryWindow, TimelinePoint } from "./history-hook";
export type { WidgetHassConfig } from "../core/widget-config";
