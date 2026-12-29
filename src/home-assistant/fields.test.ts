import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { resetStore, setState } from "../core/store";
import type { HassEntity } from "../core/types";
import { buildEntityView, getEntityView, rawEntityView } from "../entities/views";
import { rawEntityViewOf } from "./fields";
import { homeAssistantAdapter } from "./index";
import { hassMediaUrl } from "./media-url";

const now = "2026-01-01T00:00:00.000Z";

function entity(id: string, state: string, attributes: Record<string, unknown>): HassEntity {
  return {
    entity_id: id,
    state,
    attributes,
    last_changed: now,
    last_updated: now,
    context: { id: "ctx", parent_id: null, user_id: null },
  };
}

describe("the raw view", () => {
  test("lifts the resolved fields out of the attributes", () => {
    const raw = rawEntityViewOf(
      entity("sensor.power", "120", {
        device_class: "power",
        unit_of_measurement: "W",
        friendly_name: "Power",
        icon: "mdi:flash",
        supported_features: 4,
        state_class: "measurement",
      }),
      undefined,
      "kitchen",
    );
    expect(raw.attributes).toEqual({ supported_features: 4, state_class: "measurement" });
    expect([raw.deviceClass, raw.unitOfMeasurement, raw.friendlyName, raw.icon]).toEqual([
      "power",
      "W",
      "Power",
      "mdi:flash",
    ]);
    expect(raw.supportedFeatures).toBe(4);
    expect(raw.areaId).toBe("kitchen");
  });

  test("a view keeps its raw view beside it", () => {
    const view = buildEntityView(entity("light.porch", "on", { brightness: 255 }), undefined);
    expect(rawEntityView(view)?.attributes).toEqual({ brightness: 255 });
  });
});

const raw = (id: string, state: string, attributes: Record<string, unknown>) =>
  rawEntityViewOf(entity(id, state, attributes), undefined, null);

describe("the typed view", () => {
  test("every typed field reads in GlassHome words and scales", () => {
    const v = homeAssistantAdapter.toEntityView(
      raw("light.porch", "on", {
        brightness: 128,
        hs_color: [30, 50],
        color_temp_kelvin: 2700,
        supported_features: 4,
        effect_list: ["rainbow"],
        supported_color_modes: ["hs", "color_temp"],
      }),
    );
    expect(v.level).toBe(50);
    expect(v.color).toEqual({ h: 30, s: 50 });
    expect(v.colorTemp).toBe(2700);
    expect(v.can.effect).toBe(true);
    expect(v.options.effect).toEqual(["rainbow"]);
    expect(v).not.toHaveProperty("attributes");
    expect(
      homeAssistantAdapter.toEntityView(raw("light.old", "on", { color_temp: 370 })).colorTemp,
    ).toBe(2703);
    expect(
      homeAssistantAdapter.toEntityView(
        raw("media_player.den", "playing", {
          volume_level: 0.4,
          is_volume_muted: false,
          media_title: "Song",
        }),
      ).media?.title,
    ).toBe("Song");
    expect(
      homeAssistantAdapter.toEntityView(raw("cover.blind", "open", { current_position: 70 }))
        .position,
    ).toBe(70);
    expect(
      homeAssistantAdapter.toEntityView(
        raw("climate.hall", "heat", { temperature: 21, current_temperature: 19.5 }),
      ).setpoint,
    ).toBe(21);
    const pair = homeAssistantAdapter.toEntityView(
      raw("climate.hall", "heat_cool", {
        target_temp_low: 19,
        target_temp_high: 23,
        min_temp: 7,
        max_temp: 30,
        target_temp_step: 0.5,
      }),
    );
    expect(pair.setpoint).toEqual({ low: 19, high: 23 });
    expect(pair.range.setpoint).toEqual({ min: 7, max: 30, step: 0.5 });
    expect(
      homeAssistantAdapter.toEntityView(
        raw("number.limit", "1500", { min: 0, max: 3000, step: 100 }),
      ).range.value,
    ).toEqual({ min: 0, max: 3000, step: 100 });
    expect(v.range.level).toEqual({ min: 0, max: 100, step: 1 });
    expect(homeAssistantAdapter.toEntityView(raw("lock.door", "locked", {})).locked).toBe(true);
    expect(homeAssistantAdapter.toEntityView(raw("media_player.den", "paused", {})).playing).toBe(
      false,
    );
    expect(homeAssistantAdapter.toEntityView(raw("input_boolean.guest", "on", {})).kind).toBe(
      "switch",
    );
    expect(v).not.toHaveProperty("domain");
    expect(v).not.toHaveProperty("live");
  });

  test("a script reads as a scene and is on while it runs", () => {
    const running = homeAssistantAdapter.toEntityView(raw("script.night", "on", {}));
    expect([running.kind, running.on]).toEqual(["scene", true]);
    expect(homeAssistantAdapter.toEntityView(raw("script.night", "off", {})).on).toBe(false);
    expect(homeAssistantAdapter.toEntityView(raw("scene.evening", "on", {})).on).toBe(false);
  });

  test("a player names what it plays from: its app, else its source, by a name people know", () => {
    const fromOf = (a: Record<string, unknown>) =>
      homeAssistantAdapter.toEntityView(raw("media_player.den", "playing", a)).playsFrom;
    const known = ["Spotify", "Last.fm", "Disney+"];
    expect(known.map((app_name) => fromOf({ app_name, source: "TV" }))).toEqual(known);
    expect(known.map((source) => fromOf({ source }))).toEqual(known);
    const unnamed = ["com.netflix.ninja", "tv.twitch.android.app", "Default Media Receiver", "", 7];
    expect(unnamed.map((app_name) => fromOf({ app_name, source: "TV" }))).toEqual(
      unnamed.map(() => "TV"),
    );
    expect(unnamed.map((source) => fromOf({ source }))).toEqual(unnamed.map(() => undefined));
  });

  test("players, cameras, weather, fans and lamps carry the fields R-54 adds", () => {
    const player = homeAssistantAdapter.toEntityView(
      raw("media_player.den", "playing", {
        group_members: ["media_player.den", "media_player.loft"],
        shuffle: true,
        repeat: "all",
        sound_mode: "Movie",
        sound_mode_list: ["Movie", "Music"],
        supported_features: 65536,
        media_position: 42,
        media_position_updated_at: "2026-12-05T10:00:00Z",
      }),
    );
    expect(player.members).toEqual(["media_player.den", "media_player.loft"]);
    expect([player.shuffle, player.repeat, player.soundMode]).toEqual([true, "all", "Movie"]);
    expect(player.options.soundMode).toEqual(["Movie", "Music"]);
    expect(player.media?.position).toBe(42);
    expect(player.media?.positionAt).toEqual(new Date("2026-12-05T10:00:00Z"));
    const cam = homeAssistantAdapter.toEntityView(
      raw("camera.door", "idle", {
        entity_picture: "/api/camera_proxy/camera.door?token=t1",
        brand: "Reolink",
        model_name: "E1",
        motion_detection: true,
      }),
    );
    expect(cam.stream).toEqual({
      snapshot: hassMediaUrl("/api/camera_proxy/camera.door?token=t1") ?? "",
      mjpeg: hassMediaUrl("/api/camera_proxy_stream/camera.door?token=t1"),
    });
    expect([cam.brand, cam.model, cam.motionDetection]).toEqual(["Reolink", "E1", true]);
    expect(
      homeAssistantAdapter.toEntityView(raw("camera.yard", "idle", { access_token: "t2" })).stream
        ?.mjpeg,
    ).toBe(hassMediaUrl("/api/camera_proxy_stream/camera.yard?token=t2"));
    const sky = homeAssistantAdapter.toEntityView(
      raw("weather.home", "sunny", {
        temperature: 4,
        temperature_unit: "°C",
        apparent_temperature: 1,
        wind_speed: 12,
        wind_bearing: 270,
        wind_speed_unit: "km/h",
        uv_index: 2,
        pressure: 1012,
        pressure_unit: "hPa",
      }),
    );
    expect([sky.current, sky.unitOfMeasurement, sky.feelsLike, sky.uvIndex]).toEqual([
      4,
      "°C",
      1,
      2,
    ]);
    expect(sky.wind).toEqual({ speed: 12, bearing: 270, unit: "km/h" });
    expect(sky.pressure).toEqual({ value: 1012, unit: "hPa" });
    expect(
      homeAssistantAdapter.toEntityView(
        raw("fan.loft", "on", {
          current_direction: "reverse",
          percentage: 33,
          percentage_step: 33.33,
        }),
      ).range.level,
    ).toEqual({ min: 0, max: 100, step: 33.33 });
    expect(
      homeAssistantAdapter.toEntityView(raw("fan.loft", "on", { current_direction: "reverse" }))
        .direction,
    ).toBe("reverse");
    expect(
      homeAssistantAdapter.toEntityView(
        raw("light.desk", "on", { min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 }),
      ).range.colorTemp,
    ).toEqual({ min: 2200, max: 6500, step: 1 });
    expect(
      homeAssistantAdapter.toEntityView(raw("climate.hall", "heat", { hvac_action: "heating" }))
        .activity,
    ).toBe("heating");
  });

  test("a setpoint with no step of its own moves a whole degree in a Fahrenheit home", () => {
    setState((s) => {
      s.entities["climate.hall"] = entity("climate.hall", "heat", { min_temp: 45, max_temp: 95 });
    });
    flush();
    expect(getEntityView("climate.hall")?.range.setpoint).toEqual({ min: 45, max: 95, step: 0.5 });
    setState((s) => {
      s.config = { unit_system: { temperature: "°F" } } as never;
    });
    flush();
    expect(getEntityView("climate.hall")?.range.setpoint).toEqual({ min: 45, max: 95, step: 1 });
    resetStore();
  });

  test("a player that can play along with others names who it plays with, itself when alone", () => {
    const den = (attributes: Record<string, unknown>) =>
      homeAssistantAdapter.toEntityView(raw("media_player.den", "idle", attributes));
    const linkable = { supported_features: 524_288 };
    expect(den(linkable).can.members).toBe(true);
    expect(den({ supported_features: 4 }).can.members).toBe(false);
    for (const group_members of [null, [], ["media_player.den"], ["listener_not_in_hass-bar"]]) {
      expect(den({ ...linkable, group_members }).members).toEqual(["media_player.den"]);
    }
    expect(den({ supported_features: 4 })).not.toHaveProperty("members");
  });

  test("slats that only open and close move in one step; a range is only for what the entity takes", () => {
    const slats = homeAssistantAdapter.toEntityView(
      raw("cover.blind", "open", { supported_features: 1 | 2 | 16 | 32 }),
    );
    expect([slats.can.tilt, slats.range.tilt]).toEqual([true, { min: 0, max: 100, step: 100 }]);
    expect(slats.range).not.toHaveProperty("position");
    const tilting = homeAssistantAdapter.toEntityView(
      raw("cover.blind", "open", { supported_features: 4 | 128 }),
    );
    expect([tilting.range.position, tilting.range.tilt]).toEqual([
      { min: 0, max: 100, step: 1 },
      { min: 0, max: 100, step: 1 },
    ]);
    const plain = homeAssistantAdapter.toEntityView(
      raw("cover.gate", "closed", { supported_features: 3 }),
    );
    expect([plain.can.tilt, plain.range]).toEqual([false, {}]);
    const onoff = homeAssistantAdapter.toEntityView(
      raw("light.hall", "on", { supported_color_modes: ["onoff"] }),
    );
    expect(onoff.range).not.toHaveProperty("level");
    const quiet = homeAssistantAdapter.toEntityView(
      raw("media_player.den", "on", {
        source_list: ["TV"],
        sound_mode_list: ["Movie"],
        volume_level: 0.5,
      }),
    );
    expect([quiet.options, quiet.range]).toEqual([{}, {}]);
    const loud = homeAssistantAdapter.toEntityView(
      raw("media_player.den", "on", { source_list: ["TV"], supported_features: 4 | 2048 }),
    );
    expect([loud.options.source, loud.range.volume]).toEqual([
      ["TV"],
      { min: 0, max: 100, step: 1 },
    ]);
  });

  test("an entity of no kind reads its own domain and takes nothing", () => {
    const rule = homeAssistantAdapter.toEntityView(raw("automation.night", "on", {}));
    expect([rule.kind, rule.state, rule.on, rule.can, rule.options, rule.range]).toEqual([
      "automation",
      "on",
      false,
      {},
      {},
      {},
    ]);
    const odd = homeAssistantAdapter.toEntityView(
      raw("constructor.x", "on", { device_class: "door" }),
    );
    expect([odd.kind, odd.on, odd.deviceClass]).toEqual(["constructor", false, null]);
  });

  test("a fan with no speed takes no level", () => {
    const still = homeAssistantAdapter.toEntityView(raw("fan.loft", "on", {}));
    expect(still.can.level).toBe(false);
    expect(still.range).not.toHaveProperty("level");
  });

  test("on, state and reach follow the reading", () => {
    const v = homeAssistantAdapter.toEntityView(raw("light.porch", "on", {}));
    expect([v.state, v.reach, v.on]).toEqual(["on", "online", true]);
    expect(homeAssistantAdapter.toEntityView(raw("lock.door", "locked", {})).on).toBe(true);
    expect(homeAssistantAdapter.toEntityView(raw("media_player.den", "paused", {})).on).toBe(true);
    expect(homeAssistantAdapter.toEntityView(raw("media_player.den", "standby", {})).on).toBe(
      false,
    );
    expect(homeAssistantAdapter.toEntityView(raw("sensor.power", "120", {})).on).toBe(false);
    expect(homeAssistantAdapter.toEntityView(raw("water_heater.tank", "eco", {})).on).toBe(true);
    expect(homeAssistantAdapter.toEntityView(raw("water_heater.tank", "off", {})).on).toBe(false);
    const gone = homeAssistantAdapter.toEntityView(raw("light.attic", "unavailable", {}));
    expect([gone.state, gone.reach, gone.on]).toEqual([null, "offline", false]);
    const unread = homeAssistantAdapter.toEntityView(raw("sensor.power", "unknown", {}));
    expect([unread.state, unread.reach, unread.on]).toEqual([null, "online", false]);
  });

  test("a camera's stream names the live transport it advertises, and none when it advertises none", () => {
    const live = (attributes: Record<string, unknown>) =>
      homeAssistantAdapter.toEntityView(
        raw("camera.door", "idle", { access_token: "t", ...attributes }),
      ).stream?.live;
    expect(live({ frontend_stream_type: "web_rtc" })).toBe("webrtc");
    expect(live({ frontend_stream_type: "hls" })).toBe("hls");
    expect(live({ frontend_stream_type: "rtsp" })).toBeUndefined();
    expect(live({})).toBeUndefined();
  });
});

test("a weather view reads a compass word as the wind's bearing", () => {
  const wind = (wind_bearing: unknown) =>
    homeAssistantAdapter.toEntityView(
      raw("weather.home", "sunny", { wind_speed: 12, wind_speed_unit: "km/h", wind_bearing }),
    ).wind;
  expect(wind("NW")).toEqual({ speed: 12, bearing: 315, unit: "km/h" });
  expect(wind("variable")).toEqual({ speed: 12, unit: "km/h" });
});
