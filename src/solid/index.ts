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
  useCamera,
  useConnection,
  useCurrency,
  useEntities,
  useEntity,
  useEntityHistory,
  useEntityStatistics,
  useForecast,
  useHassConfig,
  useService,
  useStore,
  useTemperatureUnit,
  useToggle,
  useTurnOff,
  useTurnOn,
  useUnitSystem,
} from "./hooks";
export type { StatisticsResource } from "./hooks";
export type { WidgetHassConfig } from "../core/widget-config";

// ============================================
// DERIVED INDICES
// ============================================

export { byDomain } from "./indices";
