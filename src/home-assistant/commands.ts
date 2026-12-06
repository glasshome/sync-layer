import {
  COMMANDS,
  type Command,
  ENTITY_ID_PATTERN,
  type Kind,
  type KindsOf,
} from "@glasshome/widget-contract";
import type { EntityCommandRpc } from "../commands/types";
import type { ServiceCallShape } from "../worker/enforcement";

interface Lowered {
  service: string;
  data?: Record<string, unknown>;
}

type Lowering = (value: unknown) => Lowered | undefined;

const MAX_TEXT = 255;
const MIN_KELVIN = 1_000;
const MAX_KELVIN = 12_000;

const isBoolean = (v: unknown): v is boolean => typeof v === "boolean";
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isWithin = (v: unknown, min: number, max: number): v is number =>
  isNumber(v) && v >= min && v <= max;
const isPercent = (v: unknown): v is number => isWithin(v, 0, 100);
const isText = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= MAX_TEXT;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const call = (service: string, data?: Record<string, unknown>): Lowered =>
  data ? { service, data } : { service };

const either =
  (on: string, off: string): Lowering =>
  (v) =>
    isBoolean(v) ? call(v ? on : off) : undefined;

const bare =
  (service: string): Lowering =>
  () =>
    call(service);

const numberTo =
  (service: string, key: string, valid: (v: unknown) => v is number = isNumber): Lowering =>
  (v) =>
    valid(v) ? call(service, { [key]: v }) : undefined;

const textTo =
  (service: string, key: string): Lowering =>
  (v) =>
    isText(v) ? call(service, { [key]: v }) : undefined;

const booleanTo =
  (service: string, key: string): Lowering =>
  (v) =>
    isBoolean(v) ? call(service, { [key]: v }) : undefined;

const optionTo =
  (service: string, key: string, options: readonly string[]): Lowering =>
  (v) =>
    typeof v === "string" && options.includes(v) ? call(service, { [key]: v }) : undefined;

const power = either("turn_on", "turn_off");

const temperature: Lowering = (v) => {
  if (isNumber(v)) return call("set_temperature", { temperature: v });
  if (isRecord(v) && isNumber(v.low) && isNumber(v.high)) {
    return call("set_temperature", { target_temp_low: v.low, target_temp_high: v.high });
  }
  return undefined;
};

const ARM_SERVICES: Readonly<Record<string, string>> = Object.freeze({
  armed_home: "alarm_arm_home",
  armed_away: "alarm_arm_away",
  armed_night: "alarm_arm_night",
  armed_vacation: "alarm_arm_vacation",
  armed_custom_bypass: "alarm_arm_custom_bypass",
  disarmed: "alarm_disarm",
});

const arm: Lowering = (v) => {
  if (!isRecord(v) || typeof v.mode !== "string" || !Object.hasOwn(ARM_SERVICES, v.mode)) {
    return undefined;
  }
  const service = ARM_SERVICES[v.mode];
  if (service === undefined) return undefined;
  if (v.code === undefined) return call(service);
  return isText(v.code) ? call(service, { code: v.code }) : undefined;
};

const LOWERING = {
  power: {
    light: power,
    switch: power,
    fan: power,
    humidifier: power,
    siren: power,
    remote: power,
    media_player: power,
    climate: power,
    water_heater: power,
  },
  locked: { lock: either("lock", "unlock") },
  open: {
    cover: either("open_cover", "close_cover"),
    valve: either("open_valve", "close_valve"),
  },
  stop: { cover: bare("stop_cover"), valve: bare("stop_valve") },
  position: {
    cover: numberTo("set_cover_position", "position", isPercent),
    valve: numberTo("set_valve_position", "position", isPercent),
  },
  tilt: { cover: numberTo("set_cover_tilt_position", "tilt_position", isPercent) },
  level: {
    light: (v) =>
      !isPercent(v)
        ? undefined
        : v === 0
          ? call("turn_off")
          : call("turn_on", { brightness_pct: v }),
    fan: numberTo("set_percentage", "percentage", isPercent),
  },
  volume: {
    media_player: (v) => (isPercent(v) ? call("volume_set", { volume_level: v / 100 }) : undefined),
  },
  muted: { media_player: booleanTo("volume_mute", "is_volume_muted") },
  playing: { media_player: either("media_play", "media_pause") },
  next: { media_player: bare("media_next_track") },
  previous: { media_player: bare("media_previous_track") },
  seek: {
    media_player: numberTo(
      "media_seek",
      "seek_position",
      (v): v is number => isNumber(v) && v >= 0,
    ),
  },
  source: { media_player: textTo("select_source", "source") },
  shuffle: { media_player: booleanTo("shuffle_set", "shuffle") },
  repeat: { media_player: optionTo("repeat_set", "repeat", COMMANDS.repeat.options) },
  soundMode: { media_player: textTo("select_sound_mode", "sound_mode") },
  setpoint: {
    climate: temperature,
    water_heater: numberTo("set_temperature", "temperature"),
    humidifier: numberTo("set_humidity", "humidity", isPercent),
  },
  value: { number: numberTo("set_value", "value") },
  color: {
    light: (v) =>
      isRecord(v) && isWithin(v.h, 0, 360) && isWithin(v.s, 0, 100)
        ? call("turn_on", { hs_color: [v.h, v.s] })
        : undefined,
  },
  colorTemp: {
    light: numberTo("turn_on", "color_temp_kelvin", (v): v is number =>
      isWithin(v, MIN_KELVIN, MAX_KELVIN),
    ),
  },
  effect: { light: textTo("turn_on", "effect") },
  mode: {
    climate: textTo("set_hvac_mode", "hvac_mode"),
    humidifier: textTo("set_mode", "mode"),
    water_heater: textTo("set_operation_mode", "operation_mode"),
  },
  preset: {
    climate: textTo("set_preset_mode", "preset_mode"),
    fan: textTo("set_preset_mode", "preset_mode"),
  },
  fanMode: { climate: textTo("set_fan_mode", "fan_mode") },
  oscillating: { fan: booleanTo("oscillate", "oscillating") },
  direction: { fan: optionTo("set_direction", "direction", COMMANDS.direction.options) },
  arm: { alarm_control_panel: arm },
  option: { select: textTo("select_option", "option") },
  press: { button: bare("press"), scene: bare("turn_on") },
} as const satisfies { readonly [C in Command]: { readonly [K in KindsOf<C>]: Lowering } };

export const UNSUPPORTED = Object.freeze({ kind: "unsupported" as const });

function rowFor(command: string, kind: string): Lowering | undefined {
  if (!Object.hasOwn(LOWERING, command)) return undefined;
  const rows: Partial<Record<string, Lowering>> = LOWERING[command as Command];
  return Object.hasOwn(rows, kind) ? rows[kind] : undefined;
}

/** Each id lowers under its own prefix, so a helper read as a kind keeps its own services. */
export function lowerCommand(
  rpc: EntityCommandRpc,
  kindOf: (id: string) => Kind | undefined,
): readonly ServiceCallShape[] | typeof UNSUPPORTED {
  const row = rowFor(rpc.command, rpc.kind);
  if (!row || rpc.entityIds.length === 0) return UNSUPPORTED;
  const byPrefix = new Map<string, string[]>();
  for (const id of rpc.entityIds) {
    const prefix = ENTITY_ID_PATTERN.exec(id)?.groups?.prefix;
    if (prefix === undefined || kindOf(id) !== rpc.kind) return UNSUPPORTED;
    const ids = byPrefix.get(prefix);
    if (ids) ids.push(id);
    else byPrefix.set(prefix, [id]);
  }
  const lowered = row(rpc.value);
  if (!lowered) return UNSUPPORTED;
  return [...byPrefix].map(([domain, ids]) => ({
    domain,
    service: lowered.service,
    ...(lowered.data ? { data: { ...lowered.data } } : {}),
    target: { entity_id: ids },
  }));
}
