// fallow-ignore-file circular-dependency -- the demo source reads the session this module owns; sim/history reads it too
import type { HassForecast } from "@glasshome/ha-types";
import type { Condition } from "@glasshome/widget-contract";
import { trackCalendarEvents } from "../calendar/track";
import type { DataSource } from "../core/data-source";
import { state } from "../core/store";
import type { EntityId } from "../core/types";
import { decodeForecast } from "../core/wire";
import { num } from "../home-assistant/attributes";
import { isCondition } from "../home-assistant/forecast";
import { trackHistoryLocally, untrackHistoryLocally } from "../history/query";
import type { EntityHistoryState } from "../history/types";
import type { StatisticValue } from "../history/statistics";
import { writeForecast } from "../weather/track";
import type { ForecastType, WeatherForecast } from "../weather/types";
import { demoAssetUrl } from "./assets";
import { applyDemoServiceCall, demoModel, demoTimeMap } from "./demo-provider";
import { isEnergyEntity, synthesizeEnergyHistory, synthesizeEnergyStatistics } from "./energy-sim";
import { weatherForecastHourly } from "./kinds/readings";
import { numericSensorStatistics } from "./sensor-history";
import { demoHistory } from "./sim/history";
import { getWorld } from "./world/world";

/** The demo's front door feed, served by the dashboard itself so the demo never reaches a third party. */
const DEMO_HLS_STREAM = "/demo/camera/front-door.m3u8";

const DEMO_RAIN_CHANCE: Record<string, number> = {
  sunny: 0,
  "clear-night": 0,
  partlycloudy: 10,
  cloudy: 20,
  windy: 10,
  fog: 10,
  rainy: 80,
  pouring: 95,
  lightning: 60,
  "lightning-rainy": 85,
  snowy: 70,
  "snowy-rainy": 75,
  hail: 70,
  exceptional: 40,
};

const rainChance = (condition: unknown): number => DEMO_RAIN_CHANCE[String(condition)] ?? 10;

type AttributeRow = Record<string, unknown>;

const attributeRows = (entityId: EntityId): AttributeRow[] => {
  const raw: unknown = state.entities[entityId]?.attributes?.forecast;
  return Array.isArray(raw) ? raw : [];
};

const attributeDays = (rows: AttributeRow[]): AttributeRow[] =>
  rows.map((d) => ({
    ...d,
    precipitation_probability: d.precipitation_probability ?? rainChance(d.condition),
  }));

const modelHours = (nowMs: number): HassForecast[] =>
  weatherForecastHourly(nowMs, getWorld()).map((h) => ({
    ...h,
    precipitation_probability: rainChance(h.condition),
  }));

const nightly = (condition: Condition, hour: number): Condition =>
  condition === "sunny" && (hour < 6 || hour >= 21) ? "clear-night" : condition;

/** The next 24 hours from the top of this hour, blending today into tomorrow. */
function synthesizedHours(rows: AttributeRow[], entityState: string | undefined): HassForecast[] {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  const today = rows[0];
  const tomorrow = rows[1] ?? today;
  const high = num(today?.temperature) ?? 18;
  const low = num(today?.templow) ?? high - 5;
  const nextHigh = num(tomorrow?.temperature) ?? high;
  return Array.from({ length: 24 }, (_, i): HassForecast => {
    const at = new Date(start.getTime() + i * 60 * 60 * 1000);
    const hour = at.getHours();
    const dayMix = i < 12 ? 0 : (i - 12) / 12;
    const top = high * (1 - dayMix) + nextHigh * dayMix;
    const phase = ((hour - 6) / 24) * Math.PI * 2;
    const word = (i < 8 ? today : tomorrow)?.condition ?? entityState;
    const condition = isCondition(word) ? word : "cloudy";
    return {
      datetime: at.toISOString(),
      temperature: Math.round(((top + low) / 2 + (Math.sin(phase) * (top - low)) / 2) * 10) / 10,
      condition: nightly(condition, hour),
      precipitation_probability: rainChance(condition),
    };
  });
}

/** The rows a Home Assistant home would push, built from the entity's `forecast` attribute. */
function buildDemoForecast(
  entityId: EntityId,
  type: ForecastType,
): (HassForecast | AttributeRow)[] {
  const rows = attributeRows(entityId);
  if (rows.length === 0) return [];
  if (type !== "hourly") return attributeDays(rows);
  const model = demoModel();
  if (model?.deviceOf(entityId)?.kind === "weather") return modelHours(model.nowMs);
  return synthesizedHours(rows, state.entities[entityId]?.state);
}

const demoForecast = (entityId: EntityId, type: ForecastType): WeatherForecast[] =>
  decodeForecast({ forecast: buildDemoForecast(entityId, type) }) ?? [];

const history: DataSource["history"] = async (options) => {
  const { startTime, endTime, entityIds = [] } = options;

  // Demo windows arrive in wall time; the house runs on its own sim clock.
  const timeMap = demoTimeMap();
  if (!timeMap) return {};
  const startMs = timeMap.toSim(startTime.getTime());
  const endMs = timeMap.toSim((endTime ?? new Date()).getTime());
  // One energy sample per wall minute, however fast the demo clock runs.
  const energyStepMs = timeMap.toSim(60_000) - timeMap.toSim(0);
  const toWallSeconds = (simSeconds: number) =>
    Math.round(timeMap.toWall(simSeconds * 1000) / 1000);
  const replayed = demoHistory(
    entityIds.filter((id) => !isEnergyEntity(id)),
    startMs,
    endMs,
    (ms) => timeMap.toWall(ms),
  );
  const result: Record<EntityId, EntityHistoryState[]> = {};
  for (const id of entityIds) {
    result[id] = isEnergyEntity(id)
      ? synthesizeEnergyHistory(id, startMs, endMs, energyStepMs).map((p) => ({
          s: p.s,
          a: {},
          lu: toWallSeconds(p.lu),
        }))
      : (replayed[id] ?? []);
  }
  return result;
};

// Integrates the pure energy model across each bucket. Only hour/day periods are synthesized
// (week/month derive from these on the widget side); other numeric sensors get buckets of their demo curve.
const statistics: DataSource["statistics"] = async (statisticIds, options) => {
  const { startTime, endTime, period } = options;
  const result: Record<string, StatisticValue[]> = {};
  const statPeriod = period === "hour" || period === "day" ? period : "day";
  const endMs = (endTime ?? new Date()).getTime();
  for (const id of statisticIds) {
    result[id] = isEnergyEntity(id)
      ? synthesizeEnergyStatistics(id, startTime.getTime(), endMs, statPeriod)
      : numericSensorStatistics(id, startTime.getTime(), endMs, statPeriod);
  }
  return result;
};

const forecast: DataSource["forecast"] = async (entityId, type) => demoForecast(entityId, type);

const forecastTrackers = new Map<string, number>();

const trackForecast: DataSource["trackForecast"] = (entityId, type) => {
  const key = `${entityId}|${type}`;
  const held = forecastTrackers.get(key) ?? 0;
  forecastTrackers.set(key, held + 1);
  if (held === 0)
    queueMicrotask(() => writeForecast(entityId, type, demoForecast(entityId, type), null));
  let untracked = false;
  return () => {
    if (untracked) return;
    untracked = true;
    const left = (forecastTrackers.get(key) ?? 1) - 1;
    if (left > 0) forecastTrackers.set(key, left);
    else forecastTrackers.delete(key);
  };
};

const stream: DataSource["stream"] = async (_entityId, format) =>
  format === "hls" ? demoAssetUrl(DEMO_HLS_STREAM) : null;

export const demoSource: Omit<DataSource, "clock"> = {
  history,
  statistics,
  forecast,
  trackForecast,
  trackCalendar: trackCalendarEvents,
  trackHistory: trackHistoryLocally,
  untrackHistory: untrackHistoryLocally,
  callService: async (domain, service, serviceData, target) =>
    applyDemoServiceCall(domain, service, serviceData, target),
  stream,
};
