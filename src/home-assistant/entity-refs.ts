export interface NamedCall {
  domain: string;
  service: string;
  data?: Record<string, unknown> | null;
}

/** What the reader knows of the home. An id neither side knows still counts by its shape. */
export interface HomeIndex {
  hasEntity(entityId: string): boolean;
  /** The device's entities, or undefined for an id that is no device. */
  entitiesOfDevice(deviceId: string): readonly string[] | undefined;
}

export interface NamedEntities {
  entityIds: string[];
  /** The data names entities the reader cannot list: "all", an area, floor or label, or an unknown device. */
  unresolved: boolean;
}

// Entities from YAML can lack a registry entry, so their domain is what tells them from "song.mp3".
const ENTITY_DOMAINS: ReadonlySet<string> = new Set([
  "ai_task",
  "air_quality",
  "alarm_control_panel",
  "alert",
  "assist_satellite",
  "automation",
  "binary_sensor",
  "button",
  "calendar",
  "camera",
  "climate",
  "conversation",
  "counter",
  "cover",
  "date",
  "datetime",
  "device_tracker",
  "event",
  "fan",
  "geo_location",
  "group",
  "humidifier",
  "image",
  "image_processing",
  "input_boolean",
  "input_button",
  "input_datetime",
  "input_number",
  "input_select",
  "input_text",
  "lawn_mower",
  "light",
  "lock",
  "media_player",
  "notify",
  "number",
  "person",
  "plant",
  "proximity",
  "remote",
  "scene",
  "schedule",
  "script",
  "select",
  "sensor",
  "siren",
  "stt",
  "sun",
  "switch",
  "tag",
  "text",
  "time",
  "timer",
  "todo",
  "tts",
  "update",
  "vacuum",
  "valve",
  "wake_word",
  "water_heater",
  "weather",
  "zone",
]);

const ENTITY_ID = /^([a-z0-9_]+)\.[a-z0-9_]+$/;
export const TARGET_KEYS: ReadonlySet<string> = new Set([
  "entity_id",
  "device_id",
  "area_id",
  "floor_id",
  "label_id",
]);
// "media-source://camera/camera.yard" and "/api/camera_proxy/camera.yard" play that camera; "/local/camera.jpg" is a file.
const PLAYED_ENTITY = /\/([a-z0-9_]+?)(?:_proxy(?:_stream)?)?\/(\1\.[a-z0-9_]+)$/;
const PLACE_KEY = /^(area|floor|label)_ids?$/;
const DEVICE_KEY = /(^|_)device_ids?$/;
const ENTITY_KEY = /(^|_)entit(y|ies)(_ids?)?$/;
const SCRIPT_SERVICES: ReadonlySet<string> = new Set(["turn_on", "turn_off", "toggle", "reload"]);
// Python's strip() also drops these; JavaScript's trim() keeps them.
// oxlint-disable-next-line no-control-regex -- the separators are control characters
const PYTHON_SPACE = /^[\s\u001c-\u001f\u0085]+|[\s\u001c-\u001f\u0085]+$/g;

const normalized = (text: string) => text.replace(PYTHON_SPACE, "").toLowerCase();

const textsIn = (value: unknown): string[] =>
  typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(textsIn) : [];

const isIdList = (value: unknown) =>
  typeof value === "string" || (Array.isArray(value) && value.every((v) => typeof v === "string"));

const saysAll = (text: string) => text.split(",").some((part) => normalized(part) === "all");

/**
 * Every entity a service call names outside its target: anywhere in its data, as text or as a key,
 * and the script a call runs by its own name. Ids under a target key at the top of the data belong to
 * the caller, who expands them with the target.
 */
export function namedEntities(call: NamedCall, home: HomeIndex): NamedEntities {
  const ids = new Set<string>();
  let unresolved = false;

  const deviceEntities = (text: string) => home.entitiesOfDevice(text.replace(PYTHON_SPACE, ""));
  const cannotList = (key: string, text: string) =>
    (PLACE_KEY.test(key) && normalized(text) !== "") ||
    (ENTITY_KEY.test(key) && saysAll(text)) ||
    (DEVICE_KEY.test(key) && !deviceEntities(text));
  const readText = (text: string) => {
    for (const id of deviceEntities(text) ?? []) ids.add(id);
    for (const part of text.split(",")) {
      const words = normalized(part);
      const id = PLAYED_ENTITY.exec(words)?.[2] ?? words;
      const domain = ENTITY_ID.exec(id)?.[1];
      if (domain && (ENTITY_DOMAINS.has(domain) || home.hasEntity(id))) ids.add(id);
    }
  };
  const read = (value: unknown) => {
    if (typeof value === "string") readText(value);
    else if (Array.isArray(value)) value.forEach(read);
    else if (value && typeof value === "object") Object.entries(value).forEach(readField);
  };
  const readField = ([key, value]: [string, unknown]) => {
    if (textsIn(value).some((text) => cannotList(key, text))) unresolved = true;
    readText(key);
    read(value);
  };

  for (const field of Object.entries(call.data ?? {})) {
    if (!TARGET_KEYS.has(field[0]) || !isIdList(field[1])) readField(field);
  }
  const service = normalized(call.service);
  if (normalized(call.domain) === "script" && !SCRIPT_SERVICES.has(service)) {
    ids.add(`script.${service}`);
  }
  return { entityIds: [...ids], unresolved };
}
