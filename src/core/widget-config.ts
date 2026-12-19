import type { HassConfig } from "@glasshome/ha-types";

export const WIDGET_HASS_CONFIG_KEYS = [
  "unit_system",
  "language",
  "currency",
  "time_zone",
  "version",
  "country",
] as const;

export type WidgetHassConfig = Pick<HassConfig, (typeof WIDGET_HASS_CONFIG_KEYS)[number]>;

export function pickWidgetConfig(config: HassConfig): WidgetHassConfig {
  const { unit_system, language, currency, time_zone, version, country } = config;
  return { unit_system, language, currency, time_zone, version, country };
}
