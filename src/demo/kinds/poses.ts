import { KINDS } from "./index";
import type { DeviceSpec, KindName, SimContext } from "./types";

export interface Pose {
  words(device: DeviceSpec): readonly string[];
  rest(state: unknown, word: string, device: DeviceSpec, ctx: SimContext): unknown;
}

interface Call {
  service: string;
  data?: Record<string, unknown>;
}

type Calls = (device: DeviceSpec) => Readonly<Record<string, Call>>;

function primaryId(device: DeviceSpec): string {
  return KINDS[device.kind].entities(device).find((e) => e.primary)?.entityId ?? device.key;
}

function byCall(calls: Calls, settle: (state: unknown) => unknown = (s) => s): Pose {
  return {
    words: (device) => Object.keys(calls(device)),
    rest(state, word, device, ctx) {
      const call = calls(device)[word];
      if (!call) throw new Error(`demo: ${device.kind} cannot rest in "${word}"`);
      const event = {
        type: "call" as const,
        entityId: primaryId(device),
        service: call.service,
        data: call.data ?? {},
      };
      return settle(KINDS[device.kind].apply(state, event, device, ctx));
    },
  };
}

const ON_OFF: Calls = () => ({ on: { service: "turn_on" }, off: { service: "turn_off" } });

// The energy simulation, not the switch, decides whether these appliances run.
const SWITCH_ON_OFF: Calls = (device) => (device.params.legacyPowerId ? {} : ON_OFF(device));

const modesOf = (device: DeviceSpec, fallback: readonly string[]): readonly string[] => {
  const modes = device.params.modes;
  return Array.isArray(modes) ? modes.filter((m): m is string => typeof m === "string") : fallback;
};

const modeCalls =
  (service: string, key: string, fallback: readonly string[]): Calls =>
  (device) =>
    Object.fromEntries(modesOf(device, fallback).map((m) => [m, { service, data: { [key]: m } }]));

interface TravelingCover {
  position?: number;
  target?: number;
}

function arrived(state: unknown): unknown {
  const s = state as TravelingCover;
  if (s.position === undefined || s.target === undefined) return state;
  return { ...s, position: s.target, state: s.target > 0 ? "open" : "closed" };
}

export const POSES: Partial<Record<KindName, Pose>> = {
  cover: byCall(
    () => ({ open: { service: "open_cover" }, closed: { service: "close_cover" } }),
    arrived,
  ),
  light: byCall(ON_OFF),
  switch: byCall(SWITCH_ON_OFF),
  fan: byCall(ON_OFF),
  lock: byCall(() => ({ locked: { service: "lock" }, unlocked: { service: "unlock" } })),
  climate: byCall(modeCalls("set_hvac_mode", "hvac_mode", ["off", "heat", "cool", "auto"])),
  water_heater: byCall(modeCalls("set_operation_mode", "operation_mode", [])),
  media_player: byCall(() => ({
    playing: { service: "media_play" },
    paused: { service: "media_pause" },
  })),
};

export function poseWords(device: DeviceSpec): readonly string[] {
  return POSES[device.kind]?.words(device) ?? [];
}
