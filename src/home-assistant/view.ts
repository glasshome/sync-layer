import { DEVICE_CLASSES, type Kind } from "@glasshome/widget-contract";
import type { EntityView, RawEntityView } from "../core/types";
import { abilitiesOf } from "./abilities";
import { type Attributes, defined, flag, kelvinOf, num, text, texts } from "./attributes";
import { state } from "../core/store";
import { hassMediaUrl } from "./media-url";
import { isOn, kindOf, readState } from "./reading";

type Fields = Partial<EntityView>;
type Reader = (a: Attributes, state: string | null) => Fields;

const BRIGHTNESS_FULL = 255;

const percentOfBrightness = (b: number | undefined) =>
  b === undefined ? undefined : Math.round((b / BRIGHTNESS_FULL) * 100);

function hsOf(v: unknown): { h: number; s: number } | undefined {
  if (!Array.isArray(v)) return undefined;
  const h = num(v[0]);
  const s = num(v[1]);
  return h === undefined || s === undefined ? undefined : { h, s };
}

const light: Reader = (a) =>
  defined({
    level: percentOfBrightness(num(a.brightness)),
    color: hsOf(a.hs_color),
    colorTemp: num(a.color_temp_kelvin) ?? kelvinOf(num(a.color_temp)),
    effect: text(a.effect),
  });

const fan: Reader = (a) =>
  defined({
    level: num(a.percentage),
    preset: text(a.preset_mode),
    oscillating: flag(a.oscillating),
    direction: text(a.current_direction),
  });

function setpointOf(a: Attributes): EntityView["setpoint"] {
  const single = num(a.temperature);
  if (single !== undefined) return single;
  const low = num(a.target_temp_low);
  const high = num(a.target_temp_high);
  return low === undefined || high === undefined ? undefined : { low, high };
}

const climate: Reader = (a, state) =>
  defined({
    mode: state ?? undefined,
    setpoint: setpointOf(a),
    current: num(a.current_temperature),
    humidity: num(a.current_humidity),
    preset: text(a.preset_mode),
    fanMode: text(a.fan_mode),
    activity: text(a.hvac_action),
  });

const waterHeater: Reader = (a, state) =>
  defined({
    mode: text(a.operation_mode) ?? state ?? undefined,
    setpoint: num(a.temperature),
    current: num(a.current_temperature),
  });

const humidifier: Reader = (a) =>
  defined({
    mode: text(a.mode),
    setpoint: num(a.humidity),
    current: num(a.current_humidity),
    activity: text(a.action),
  });

const opening =
  (tilted: boolean): Reader =>
  (a, state) =>
    defined({
      position: num(a.current_position),
      tilt: tilted ? num(a.current_tilt_position) : undefined,
      open: state === null ? undefined : state !== "closed",
    });

function mediaOf(a: Attributes): EntityView["media"] {
  const at = text(a.media_position_updated_at);
  const media = defined({
    title: text(a.media_title),
    artist: text(a.media_artist),
    album: text(a.media_album_name),
    duration: num(a.media_duration),
    position: num(a.media_position),
    positionAt: at === undefined ? undefined : new Date(at),
  });
  return Object.keys(media).length > 0 ? media : undefined;
}

const mediaPlayer: Reader = (a, state) => {
  const volume = num(a.volume_level);
  return defined({
    volume: volume === undefined ? undefined : Math.round(volume * 100),
    muted: flag(a.is_volume_muted),
    playing: state === null ? undefined : state === "playing",
    shuffle: flag(a.shuffle),
    repeat: text(a.repeat),
    soundMode: text(a.sound_mode),
    source: text(a.source),
    members: texts(a.group_members),
    media: mediaOf(a),
  });
};

function withUnit(value: unknown, unit: unknown): { value: number; unit: string } | undefined {
  const n = num(value);
  const u = text(unit);
  return n === undefined || u === undefined ? undefined : { value: n, unit: u };
}

function windOf(a: Attributes): EntityView["wind"] {
  const speed = num(a.wind_speed);
  const unit = text(a.wind_speed_unit);
  if (speed === undefined || unit === undefined) return undefined;
  return defined({ speed, unit, bearing: num(a.wind_bearing) }) as EntityView["wind"];
}

const weather: Reader = (a) =>
  defined({
    current: num(a.temperature),
    unitOfMeasurement: text(a.temperature_unit),
    humidity: num(a.humidity),
    feelsLike: num(a.apparent_temperature),
    uvIndex: num(a.uv_index),
    wind: windOf(a),
    pressure: withUnit(a.pressure, a.pressure_unit),
    visibility: withUnit(a.visibility, a.visibility_unit),
  });

const camera: Reader = (a) =>
  defined({
    brand: text(a.brand),
    model: text(a.model_name),
    motionDetection: flag(a.motion_detection),
  });

const READERS: { readonly [K in Kind]?: Reader } = {
  light,
  fan,
  climate,
  water_heater: waterHeater,
  humidifier,
  cover: opening(true),
  valve: opening(false),
  media_player: mediaPlayer,
  weather,
  camera,
  lock: (_a, state) => defined({ locked: state === null ? undefined : state === "locked" }),
  number: (_a, state) => defined({ value: state === null ? undefined : num(Number(state)) }),
  select: (_a, state) => defined({ option: state ?? undefined }),
};

function deviceClassOf(kind: Kind, value: string | null | undefined): string | null {
  const known: readonly string[] | undefined = (
    DEVICE_CLASSES as Readonly<Record<string, readonly string[]>>
  )[kind];
  return value && known?.includes(value) ? value : null;
}

/** The camera's snapshot path, from its picture or else its id and token. */
function snapshotPath(id: string, a: Attributes): string | undefined {
  const picture = text(a.entity_picture);
  if (picture !== undefined) return picture;
  const token = text(a.access_token);
  return token === undefined ? undefined : `/api/camera_proxy/${id}?token=${token}`;
}

function addLoadables(view: Fields, kind: Kind, id: string, a: Attributes): void {
  const picture = text(a.entity_picture);
  if (picture !== undefined) {
    Object.defineProperty(view, "picture", { enumerable: true, get: () => hassMediaUrl(picture) });
  }
  const snapshot = kind === "camera" ? snapshotPath(id, a) : undefined;
  if (snapshot === undefined) return;
  const mjpeg = snapshot.replace("/api/camera_proxy/", "/api/camera_proxy_stream/");
  Object.defineProperty(view, "stream", {
    enumerable: true,
    get: () => ({ snapshot: hassMediaUrl(snapshot), mjpeg: hassMediaUrl(mjpeg) }),
  });
}

/** The view in GlassHome words, read from Home Assistant's raw view. */
export function toEntityView(raw: RawEntityView): EntityView {
  // An id with no kind keeps its own prefix, so `./hass` readers still reach its raw view.
  const kind = kindOf(raw.id) ?? (raw.domain as Kind);
  const a: Attributes = raw.attributes;
  const { state: reading, reach } = readState(raw.state);
  const view: Fields = {
    id: raw.id,
    kind,
    state: reading,
    reach,
    on: isOn(kind, reading, reach),
    name: raw.name,
    friendlyName: raw.friendlyName,
    areaId: raw.areaId,
    deviceId: raw.deviceId,
    icon: raw.icon,
    deviceClass: deviceClassOf(kind, raw.deviceClass) as EntityView["deviceClass"],
    unitOfMeasurement: raw.unitOfMeasurement ?? null,
    lastChanged: raw.lastChanged,
    lastUpdated: raw.lastUpdated,
    labels: raw.labels,
    aliases: raw.aliases,
    ...READERS[kind]?.(a, reading),
    ...abilitiesOf(
      kind,
      a,
      raw.supportedFeatures ?? num(a.supported_features) ?? 0,
      state.config?.unit_system?.temperature?.includes("F") ?? false,
    ),
  };
  const battery = num(a.battery_level);
  if (battery !== undefined) view.battery = battery;
  addLoadables(view, kind, raw.id, a);
  return view as EntityView;
}
