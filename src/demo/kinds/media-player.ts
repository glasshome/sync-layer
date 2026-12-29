import { DEMO_ALBUM_COVER } from "../demo-album-cover";
import { entityIdFor } from "./types";
import type { DeviceKind, ServiceCall } from "./types";

interface MediaTrack {
  title: string;
  artist?: string;
  album?: string;
  cover?: string;
  seconds?: number;
}

interface MediaPlayerParams {
  sources?: string[];
  tracks: MediaTrack[];
  deviceClass?: string;
  contentType?: string;
}

/** What players that are linked share. */
interface Playing {
  on: boolean;
  playing: boolean;
  /** Someone else's tracks, while this player follows them. */
  tracks?: MediaTrack[];
  trackIndex: number;
  shuffle: boolean;
  repeat: string;
  /** What `play_media` put on, ahead of the tracks. */
  stream?: { title: string; picture?: string };
  positionSec: number;
  positionUpdatedMs: number;
}

interface MediaPlayerState extends Playing {
  volume: number;
  muted: boolean;
  source?: string;
  /** Everyone who plays together, the leader first; only itself when alone. */
  group: string[];
}

const MEDIA_DURATION_SEC = 180;
/** Home Assistant's feature bits: play, pause, stop, skip, seek, volume, mute, power, play media, browse. */
const MEDIA_FEATURES = 1 | 2 | 4 | 8 | 16 | 32 | 128 | 256 | 512 | 4096 | 16384 | 131072;
const MEDIA_SOURCE = 2048;
const MEDIA_SHUFFLE_REPEAT = 32768 | 262144;
const MEDIA_GROUPING = 524288;

const isTv = (p: MediaPlayerParams) => p.deviceClass === "tv";

const mediaFeatures = (p: MediaPlayerParams) =>
  MEDIA_FEATURES |
  (p.sources ? MEDIA_SOURCE : 0) |
  (isTv(p) ? 0 : MEDIA_SHUFFLE_REPEAT | MEDIA_GROUPING);

const trackSeconds = (tracks: MediaTrack[], index: number) =>
  tracks[index]?.seconds ?? MEDIA_DURATION_SEC;

function skipMediaTrack(
  s: MediaPlayerState,
  nowMs: number,
  trackCount: number,
  delta: number,
): MediaPlayerState {
  if (trackCount === 0) return s;
  return {
    ...s,
    trackIndex: (s.trackIndex + delta + trackCount) % trackCount,
    positionSec: 0,
    positionUpdatedMs: nowMs,
  };
}

function playOn(s: MediaPlayerState, tracks: MediaTrack[], seconds: number, nowMs: number) {
  const total = tracks.reduce((sum, _, i) => sum + trackSeconds(tracks, i), 0);
  let positionSec = (s.positionSec + seconds) % total;
  let trackIndex = s.trackIndex;
  while (positionSec >= trackSeconds(tracks, trackIndex)) {
    positionSec -= trackSeconds(tracks, trackIndex);
    trackIndex = (trackIndex + 1) % tracks.length;
  }
  return { ...s, positionSec, trackIndex, positionUpdatedMs: nowMs };
}

function streamOf(data: Record<string, unknown>) {
  const extra = (data.extra ?? {}) as { title?: string; thumb?: string };
  return { title: extra.title ?? String(data.media_content_id), picture: extra.thumb };
}

/** Takes players in; one that follows leaves its own group first. */
function takeIn(s: MediaPlayerState, members: unknown, id: string): MediaPlayerState {
  if (!Array.isArray(members)) return s;
  const own = s.group[0] === id ? s.group : [id];
  return { ...s, group: [...new Set([...own, ...members.map(String)])] };
}

/** Back to its own music, silent. */
function leave(s: MediaPlayerState, id: string, nowMs: number): MediaPlayerState {
  if (s.group.length < 2) return s;
  return {
    ...s,
    group: [id],
    playing: false,
    tracks: undefined,
    stream: undefined,
    trackIndex: 0,
    positionSec: 0,
    positionUpdatedMs: nowMs,
  };
}

const MEDIA_CALLS: Record<
  string,
  (
    s: MediaPlayerState,
    data: Record<string, unknown>,
    at: { id: string; tracks: MediaTrack[]; nowMs: number },
  ) => MediaPlayerState
> = {
  media_play_pause: (s) => ({ ...s, on: true, playing: !s.playing }),
  media_play: (s) => ({ ...s, on: true, playing: true }),
  media_pause: (s) => ({ ...s, playing: false }),
  media_stop: (s) => ({ ...s, playing: false, stream: undefined }),
  play_media: (s, data) => ({ ...s, on: true, playing: true, stream: streamOf(data) }),
  media_next_track: (s, _, { tracks, nowMs }) => skipMediaTrack(s, nowMs, tracks.length, 1),
  media_previous_track: (s, _, { tracks, nowMs }) => skipMediaTrack(s, nowMs, tracks.length, -1),
  media_seek: (s, data, { nowMs }) =>
    data.seek_position != null
      ? { ...s, positionSec: Number(data.seek_position), positionUpdatedMs: nowMs }
      : s,
  volume_set: (s, data) =>
    data.volume_level != null ? { ...s, volume: Number(data.volume_level) } : s,
  volume_mute: (s, data) => ({ ...s, muted: data.is_volume_muted === true }),
  shuffle_set: (s, data) => ({ ...s, shuffle: data.shuffle === true }),
  repeat_set: (s, data) => (typeof data.repeat === "string" ? { ...s, repeat: data.repeat } : s),
  select_source: (s, { source }, { tracks }) => {
    if (typeof source !== "string") return s;
    // With no tracks of its own, the source is what plays.
    const stream = tracks.length > 0 ? {} : { on: true, playing: true, stream: { title: source } };
    return { ...s, source, ...stream };
  },
  turn_on: (s) => ({ ...s, on: true }),
  turn_off: (s) => ({ ...s, on: false, playing: false }),
  join: (s, { group_members }, { id }) => takeIn(s, group_members, id),
  unjoin: (s, _, { id, nowMs }) => leave(s, id, nowMs),
  /** The demo's own word: a linked player told what its group is and plays. */
  follow: (s, { group, playing }) => ({
    ...s,
    ...(playing as Playing | undefined),
    group: group as string[],
  }),
};

/** What a player keeps to itself while it is linked. */
const ITS_OWN = new Set(["volume_set", "volume_mute", "follow"]);

const playingOf = (s: MediaPlayerState, tracks: MediaTrack[]): Playing => ({
  on: s.on,
  playing: s.playing,
  tracks,
  trackIndex: s.trackIndex,
  shuffle: s.shuffle,
  repeat: s.repeat,
  stream: s.stream,
  positionSec: s.positionSec,
  positionUpdatedMs: s.positionUpdatedMs,
});

/** What a player that is on does, and what it says about it. */
function nowPlaying(s: MediaPlayerState, p: MediaPlayerParams) {
  const doing = s.playing ? "playing" : "paused";
  if (s.stream)
    return {
      doing,
      media: {
        media_title: s.stream.title,
        media_content_type: "music",
        entity_picture: s.stream.picture,
      },
    };
  const tracks = s.tracks ?? p.tracks;
  const track = tracks[s.trackIndex] ?? tracks[0];
  if (!track) return { doing: "idle" };
  // A television's other inputs keep to themselves what they show.
  if (isTv(p) && s.source && s.source !== p.sources?.[0]) return { doing: "on" };
  return {
    doing,
    media: {
      media_title: track.title,
      media_artist: track.artist,
      media_album_name: track.album,
      media_content_type: p.contentType ?? "music",
      entity_picture: track.cover ?? DEMO_ALBUM_COVER,
      media_duration: trackSeconds(tracks, s.trackIndex),
      media_position: Math.round(s.positionSec),
      media_position_updated_at: new Date(s.positionUpdatedMs).toISOString(),
    },
  };
}

const ask = (
  service: string,
  entityIds: string[],
  data: Record<string, unknown> = {},
): ServiceCall[] =>
  entityIds.length > 0 ? [{ domain: "media_player", service, data, entityIds }] : [];

export const mediaPlayer: DeviceKind = {
  entities(device) {
    return [
      {
        entityId: entityIdFor("media_player", device, "media_player"),
        name: device.name,
        supportedFeatures: mediaFeatures(device.params as unknown as MediaPlayerParams),
        primary: true,
      },
    ];
  },
  apply(state, event, device, ctx) {
    const p = device.params as unknown as MediaPlayerParams;
    const id = entityIdFor("media_player", device, "media_player");
    const s = (state as MediaPlayerState | undefined) ?? {
      on: true,
      playing: false,
      trackIndex: 0,
      volume: 0.4,
      muted: false,
      shuffle: false,
      repeat: "off",
      source: p.sources?.[0],
      group: [id],
      positionSec: 0,
      positionUpdatedMs: ctx.nowMs,
    };
    const tracks = s.tracks ?? p.tracks;
    if (event.type === "tick")
      return s.playing && tracks.length > 0 ? playOn(s, tracks, event.dtMs / 1000, ctx.nowMs) : s;
    if (event.type !== "call") return s;
    return MEDIA_CALLS[event.service]?.(s, event.data, { id, tracks, nowMs: ctx.nowMs }) ?? s;
  },
  effects(state, event, device, before) {
    if (event.type !== "call" || ITS_OWN.has(event.service)) return [];
    const s = state as MediaPlayerState;
    const was = (before as MediaPlayerState | undefined)?.group ?? s.group;
    const { tracks } = device.params as unknown as MediaPlayerParams;
    const left = was.filter((id) => !s.group.includes(id));
    return [
      ...ask(
        "unjoin",
        s.group.filter((id) => !was.includes(id)),
      ),
      ...ask("follow", left, { group: left }),
      ...ask(
        "follow",
        s.group.filter((id) => id !== event.entityId),
        { group: s.group, playing: playingOf(s, s.tracks ?? tracks) },
      ),
    ];
  },
  project(state, device) {
    const s = state as MediaPlayerState;
    const p = device.params as unknown as MediaPlayerParams;
    const id = entityIdFor("media_player", device, "media_player");
    const always = {
      supported_features: mediaFeatures(p),
      ...(p.deviceClass ? { device_class: p.deviceClass } : {}),
      ...(p.sources ? { source_list: p.sources } : {}),
      ...(isTv(p) ? {} : { group_members: s.group }),
    };
    if (!s.on) return { [id]: { state: "off", attributes: always } };
    const { doing, media } = nowPlaying(s, p);
    const attributes = {
      ...always,
      volume_level: s.volume,
      is_volume_muted: s.muted,
      ...(p.sources ? { source: s.source ?? p.sources[0] } : {}),
      ...(isTv(p) ? {} : { shuffle: s.shuffle, repeat: s.repeat }),
      ...media,
    };
    return { [id]: { state: doing, attributes } };
  },
  handles: Object.keys(MEDIA_CALLS),
};
