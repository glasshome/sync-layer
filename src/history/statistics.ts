/**
 * Long-term Statistics Fetching
 *
 * Reads HA's recorder long-term statistics via `recorder/statistics_during_period`.
 *
 * @packageDocumentation
 */

import { dataSource } from "../core/data-source";

/**
 * A single statistics bucket for one statistic id.
 *
 * HA 2023.6+ omits columns that were not requested and may omit null
 * columns, so every value field is optional. `start`/`end` are normalized
 * to ms epoch numbers regardless of the version's wire format.
 */
export interface StatisticValue {
  /** Bucket start (ms epoch) */
  start: number;
  /** Bucket end (ms epoch) */
  end: number;
  mean?: number;
  sum?: number;
  min?: number;
  max?: number;
  state?: number;
  change?: number;
}

/** Aggregation period for statistics buckets. */
export type StatisticsPeriod = "5minute" | "hour" | "day" | "week" | "month";

/**
 * Options for {@link fetchStatisticsDuringPeriod}.
 */
export interface StatisticsQueryOptions {
  /** Start time (required) */
  startTime: Date;
  /** End time (optional, defaults to now on the HA side) */
  endTime?: Date;
  /** Aggregation period */
  period: StatisticsPeriod;
}

export const STATISTIC_TYPES = ["mean", "sum", "min", "max", "state", "change"] as const;

/**
 * HA returns start/end as ISO strings or ms numbers depending on version.
 * Normalize both shapes to ms epoch numbers; unparseable values become NaN.
 */
export function normalizeStatisticTime(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return new Date(value).getTime();
  return Number.NaN;
}

function normalizeNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

export function normalizeStatisticValue(raw: Record<string, unknown>): StatisticValue {
  const value: StatisticValue = {
    start: normalizeStatisticTime(raw.start),
    end: normalizeStatisticTime(raw.end),
  };

  const mean = normalizeNumber(raw.mean);
  if (mean !== undefined) value.mean = mean;
  const sum = normalizeNumber(raw.sum);
  if (sum !== undefined) value.sum = sum;
  const min = normalizeNumber(raw.min);
  if (min !== undefined) value.min = min;
  const max = normalizeNumber(raw.max);
  if (max !== undefined) value.max = max;
  const stateVal = normalizeNumber(raw.state);
  if (stateVal !== undefined) value.state = stateVal;
  const change = normalizeNumber(raw.change);
  if (change !== undefined) value.change = change;

  return value;
}

/**
 * Fetch long-term statistics for one or more statistic ids during a period.
 *
 * Statistic ids with no data are returned as empty arrays so callers never
 * hit `undefined`.
 */
export function fetchStatisticsDuringPeriod(
  statisticIds: string[],
  options: StatisticsQueryOptions,
): Promise<Record<string, StatisticValue[]>> {
  return dataSource().statistics(statisticIds, options);
}
