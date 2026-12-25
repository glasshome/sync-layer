import { COMMANDS, type Command, type Kind } from "@glasshome/widget-contract";
import type { CommandRange } from "../core/types";
import { type Attributes, hasBit, kelvinOf, num, texts } from "./attributes";

export type Abilities = {
  can: Partial<Record<Command, boolean>>;
  options: Partial<Record<Command, readonly string[]>>;
  range: Partial<Record<Command, CommandRange>>;
};

/** What the home knows beside the entity's own records, read only for the kinds that use it. */
export type ViewFacts = {
  fahrenheit?: boolean;
  /** The players a player can play together with, itself included. */
  players?: readonly string[];
};

const PERCENT: CommandRange = Object.freeze({ min: 0, max: 100, step: 1 });
const COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];

const span = (min: unknown, max: unknown, step: number): CommandRange | undefined => {
  const low = num(min);
  const high = num(max);
  return low === undefined || high === undefined ? undefined : { min: low, max: high, step };
};

function compact<T>(record: Partial<Record<Command, T | undefined>>): Partial<Record<Command, T>> {
  const out: Partial<Record<Command, T>> = {};
  for (const [command, value] of Object.entries(record) as [Command, T | undefined][]) {
    if (value !== undefined) out[command] = value;
  }
  return out;
}

const LIGHT_EFFECT = 4;

function light(a: Attributes, features: number): Abilities {
  const modes = texts(a.supported_color_modes) ?? [];
  const dimmable =
    modes.length > 0 ? modes.some((mode) => mode !== "onoff") : num(a.brightness) !== undefined;
  const effect = hasBit(features, LIGHT_EFFECT);
  const kelvin = span(
    num(a.min_color_temp_kelvin) ?? kelvinOf(num(a.max_mireds)),
    num(a.max_color_temp_kelvin) ?? kelvinOf(num(a.min_mireds)),
    1,
  );
  return {
    can: {
      power: true,
      level: dimmable,
      color: modes.some((mode) => COLOR_MODES.includes(mode)),
      colorTemp: modes.includes("color_temp"),
      effect,
    },
    options: compact({ effect: effect ? texts(a.effect_list) : undefined }),
    range: compact({ level: dimmable ? PERCENT : undefined, colorTemp: kelvin }),
  };
}

const FAN = { oscillate: 2, direction: 4, preset: 8 } as const;

function fan(a: Attributes, features: number): Abilities {
  const step = num(a.percentage_step);
  const speed = num(a.percentage) !== undefined || step !== undefined;
  const direction = hasBit(features, FAN.direction);
  return {
    can: {
      power: true,
      level: speed,
      oscillating: hasBit(features, FAN.oscillate),
      direction,
      preset: hasBit(features, FAN.preset),
    },
    options: compact({
      preset: texts(a.preset_modes),
      direction: direction ? COMMANDS.direction.options : undefined,
    }),
    range: compact({ level: speed ? { min: 0, max: 100, step: step ?? 1 } : undefined }),
  };
}

const CLIMATE = { target: 1, targetRange: 2, fanMode: 8, preset: 16, off: 128, on: 256 } as const;

/** Home Assistant's step when an entity names none: a whole degree in a Fahrenheit home, else a half. */
const setpointStep = (a: Attributes, { fahrenheit }: ViewFacts) =>
  num(a.target_temp_step) ?? (fahrenheit ? 1 : 0.5);

function climate(a: Attributes, features: number, home: ViewFacts): Abilities {
  const modes = texts(a.hvac_modes);
  return {
    can: {
      power: hasBit(features, CLIMATE.on) || hasBit(features, CLIMATE.off),
      setpoint: hasBit(features, CLIMATE.target) || hasBit(features, CLIMATE.targetRange),
      mode: (modes?.length ?? 0) > 0,
      preset: hasBit(features, CLIMATE.preset),
      fanMode: hasBit(features, CLIMATE.fanMode),
    },
    options: compact({ mode: modes, preset: texts(a.preset_modes), fanMode: texts(a.fan_modes) }),
    range: compact({ setpoint: span(a.min_temp, a.max_temp, setpointStep(a, home)) }),
  };
}

const WATER_HEATER = { target: 1, mode: 2, power: 8 } as const;

function waterHeater(a: Attributes, features: number, home: ViewFacts): Abilities {
  return {
    can: {
      power: hasBit(features, WATER_HEATER.power),
      setpoint: hasBit(features, WATER_HEATER.target),
      mode: hasBit(features, WATER_HEATER.mode),
    },
    options: compact({ mode: texts(a.operation_list) }),
    range: compact({ setpoint: span(a.min_temp, a.max_temp, setpointStep(a, home)) }),
  };
}

const HUMIDIFIER_MODES = 1;

function humidifier(a: Attributes, features: number): Abilities {
  return {
    can: { power: true, setpoint: true, mode: hasBit(features, HUMIDIFIER_MODES) },
    options: compact({ mode: texts(a.available_modes) }),
    range: compact({ setpoint: span(a.min_humidity, a.max_humidity, 1) }),
  };
}

const COVER = {
  open: 1,
  close: 2,
  position: 4,
  stop: 8,
  openTilt: 16,
  closeTilt: 32,
  tilt: 128,
} as const;

const SLATS_OPEN_OR_CLOSED: CommandRange = Object.freeze({ min: 0, max: 100, step: 100 });

function tiltSpan(features: number): CommandRange | undefined {
  if (hasBit(features, COVER.tilt)) return PERCENT;
  return hasBit(features, COVER.openTilt) && hasBit(features, COVER.closeTilt)
    ? SLATS_OPEN_OR_CLOSED
    : undefined;
}

function cover(_a: Attributes, features: number): Abilities {
  const position = hasBit(features, COVER.position);
  const tilt = tiltSpan(features);
  return {
    can: {
      open: hasBit(features, COVER.open) || hasBit(features, COVER.close),
      stop: hasBit(features, COVER.stop),
      position,
      tilt: tilt !== undefined,
    },
    options: {},
    range: compact({ position: position ? PERCENT : undefined, tilt }),
  };
}

function valve(_a: Attributes, features: number): Abilities {
  const position = hasBit(features, COVER.position);
  return {
    can: {
      open: hasBit(features, COVER.open) || hasBit(features, COVER.close),
      stop: hasBit(features, COVER.stop),
      position,
    },
    options: {},
    range: compact({ position: position ? PERCENT : undefined }),
  };
}

const PLAYER = {
  pause: 1,
  seek: 2,
  volume: 4,
  mute: 8,
  previous: 16,
  next: 32,
  on: 128,
  off: 256,
  source: 2048,
  play: 16384,
  shuffle: 32768,
  soundMode: 65536,
  repeat: 262144,
  grouping: 524288,
} as const;

/** Whether a player with these features can play together with others. */
export const canLink = (features: number): boolean => hasBit(features, PLAYER.grouping);

function mediaPlayer(a: Attributes, features: number, { players }: ViewFacts): Abilities {
  const has = (bit: number) => hasBit(features, bit);
  const repeat = has(PLAYER.repeat);
  const duration = has(PLAYER.seek) ? num(a.media_duration) : undefined;
  return {
    can: {
      power: has(PLAYER.on) || has(PLAYER.off),
      volume: has(PLAYER.volume),
      muted: has(PLAYER.mute),
      playing: has(PLAYER.pause) || has(PLAYER.play),
      next: has(PLAYER.next),
      previous: has(PLAYER.previous),
      seek: has(PLAYER.seek),
      source: has(PLAYER.source),
      shuffle: has(PLAYER.shuffle),
      repeat,
      soundMode: has(PLAYER.soundMode),
      members: canLink(features),
    },
    options: compact({
      source: has(PLAYER.source) ? texts(a.source_list) : undefined,
      soundMode: has(PLAYER.soundMode) ? texts(a.sound_mode_list) : undefined,
      repeat: repeat ? COMMANDS.repeat.options : undefined,
      members: canLink(features) ? players : undefined,
    }),
    range: compact({
      volume: has(PLAYER.volume) ? PERCENT : undefined,
      seek: duration === undefined ? undefined : { min: 0, max: duration, step: 1 },
    }),
  };
}

const NONE: Abilities = Object.freeze({ can: {}, options: {}, range: {} });

type Reader = (a: Attributes, features: number, home: ViewFacts) => Abilities;

const only =
  (command: Command): Reader =>
  () => ({ can: { [command]: true }, options: {}, range: {} });

const ABILITIES: { readonly [K in Kind]?: Reader } = {
  light,
  fan,
  climate,
  water_heater: waterHeater,
  humidifier,
  cover,
  valve,
  media_player: mediaPlayer,
  lock: only("locked"),
  switch: only("power"),
  siren: only("power"),
  remote: only("power"),
  alarm_control_panel: only("arm"),
  button: only("press"),
  scene: only("press"),
  number: (a) => ({
    can: { value: true },
    options: {},
    range: compact({ value: span(a.min, a.max, num(a.step) ?? 1) }),
  }),
  select: (a) => ({
    can: { option: true },
    options: compact({ option: texts(a.options) }),
    range: {},
  }),
};

/** Which commands an entity takes, the words a command picks from, and the span a ranged one moves in. */
export function abilitiesOf(
  kind: Kind,
  a: Attributes,
  features: number,
  home: ViewFacts,
): Abilities {
  const read = Object.hasOwn(ABILITIES, kind) ? ABILITIES[kind] : undefined;
  return read?.(a, features, home) ?? NONE;
}
