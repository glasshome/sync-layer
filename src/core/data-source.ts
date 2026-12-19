import { type Clock, systemClock } from "@glasshome/widget-contract/clock";
import type { CalendarWindowOptions } from "../calendar/types";
import type { StreamFormat } from "../camera/types";
import type { ServiceTarget } from "../commands/types";
import type { StatisticsQueryOptions, StatisticValue } from "../history/statistics";
import type {
  EntityHistoryData,
  EntityHistoryQueryOptions,
  EntityHistoryState,
  HistoryQueryOptions,
} from "../history/types";
import type { ForecastType, WeatherForecast } from "../weather/types";
import type { EntityId } from "./types";

/** Where history, statistics, forecasts, calendars, services and streams come from. */
export interface DataSource {
  history(options: HistoryQueryOptions): Promise<Record<EntityId, EntityHistoryState[]>>;
  statistics(
    statisticIds: string[],
    options: StatisticsQueryOptions,
  ): Promise<Record<string, StatisticValue[]>>;
  forecast(entityId: EntityId, type: ForecastType): Promise<WeatherForecast[]>;
  trackForecast(entityId: EntityId, type: ForecastType): () => void;
  trackCalendar(entityId: EntityId, options?: CalendarWindowOptions): () => void;
  trackHistory(entityId: EntityId, options: EntityHistoryQueryOptions): Promise<EntityHistoryData>;
  untrackHistory(entityId: EntityId): void;
  callService(
    domain: string,
    service: string,
    serviceData?: Record<string, unknown>,
    target?: ServiceTarget,
  ): Promise<void>;
  stream(entityId: EntityId, format: StreamFormat): Promise<string | null>;
  clock: Clock;
}

class NoSourceError extends Error {
  readonly kind = "no_source";

  constructor(member: string) {
    super(`no data source installed for ${member}`);
  }
}

const refuse = (member: string) => () => Promise.reject(new NoSourceError(member));
const noop = () => () => {};

const none: DataSource = {
  history: refuse("history"),
  statistics: refuse("statistics"),
  forecast: refuse("forecast"),
  trackForecast: noop,
  trackCalendar: noop,
  trackHistory: refuse("trackHistory"),
  untrackHistory: () => {},
  callService: refuse("callService"),
  stream: refuse("stream"),
  clock: systemClock,
};

const layers: Partial<DataSource>[] = [];
let current: DataSource = none;

export function dataSource(): DataSource {
  return current;
}

const clockListeners = new Set<() => void>();

/** Calls `listener` whenever installing or removing a layer changes the clock in effect. */
export function onClockChange(listener: () => void): () => void {
  clockListeners.add(listener);
  return () => void clockListeners.delete(listener);
}

function rebuild() {
  const before = current.clock;
  current = Object.assign({}, none, ...layers);
  if (current.clock !== before) for (const listener of [...clockListeners]) listener();
}

/** Lays `source` over the ones in place; the returned function removes this layer alone, in any order. */
export function installDataSource(source: Partial<DataSource>): () => void {
  const layer = { ...source };
  layers.push(layer);
  rebuild();
  return () => {
    const at = layers.indexOf(layer);
    if (at === -1) return;
    layers.splice(at, 1);
    rebuild();
  };
}
