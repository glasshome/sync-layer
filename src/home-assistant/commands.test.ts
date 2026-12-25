import { describe, expect, test } from "bun:test";
import type { EntityCommandRpc } from "../commands/types";
import { homeAssistantAdapter, stateAttribute } from "./index";

const lower = (rpc: EntityCommandRpc) => homeAssistantAdapter.lowerCommand(rpc);

describe("lowering a command to Home Assistant services", () => {
  test("level on a light sends brightness_pct, and 0 turns it off", () => {
    expect(
      lower({ kind: "light", command: "level", entityIds: ["light.porch"], value: 40 }),
    ).toEqual([
      {
        domain: "light",
        service: "turn_on",
        data: { brightness_pct: 40 },
        target: { entity_id: ["light.porch"] },
      },
    ]);
    expect(
      lower({ kind: "light", command: "level", entityIds: ["light.porch"], value: 0 }),
    ).toEqual([{ domain: "light", service: "turn_off", target: { entity_id: ["light.porch"] } }]);
  });

  test("media player words", () => {
    const den = ["media_player.den"];
    expect(lower({ kind: "media_player", command: "volume", entityIds: den, value: 40 })).toEqual([
      {
        domain: "media_player",
        service: "volume_set",
        data: { volume_level: 0.4 },
        target: { entity_id: den },
      },
    ]);
    expect(
      lower({ kind: "media_player", command: "playing", entityIds: den, value: false }),
    ).toEqual([{ domain: "media_player", service: "media_pause", target: { entity_id: den } }]);
    expect(
      lower({ kind: "media_player", command: "shuffle", entityIds: den, value: true }),
    ).toEqual([
      {
        domain: "media_player",
        service: "shuffle_set",
        data: { shuffle: true },
        target: { entity_id: den },
      },
    ]);
    expect(
      lower({ kind: "media_player", command: "repeat", entityIds: den, value: "one" }),
    ).toEqual([
      {
        domain: "media_player",
        service: "repeat_set",
        data: { repeat: "one" },
        target: { entity_id: den },
      },
    ]);
    expect(
      lower({ kind: "media_player", command: "soundMode", entityIds: den, value: "Movie" }),
    ).toEqual([
      {
        domain: "media_player",
        service: "select_sound_mode",
        data: { sound_mode: "Movie" },
        target: { entity_id: den },
      },
    ]);
  });

  test("lock, cover, climate, alarm and fan words", () => {
    expect(
      lower({ kind: "lock", command: "locked", entityIds: ["lock.door"], value: false }),
    ).toEqual([{ domain: "lock", service: "unlock", target: { entity_id: ["lock.door"] } }]);
    expect(lower({ kind: "cover", command: "stop", entityIds: ["cover.blind"] })).toEqual([
      { domain: "cover", service: "stop_cover", target: { entity_id: ["cover.blind"] } },
    ]);
    expect(
      lower({
        kind: "climate",
        command: "setpoint",
        entityIds: ["climate.hall"],
        value: { low: 19, high: 23 },
      }),
    ).toEqual([
      {
        domain: "climate",
        service: "set_temperature",
        data: { target_temp_low: 19, target_temp_high: 23 },
        target: { entity_id: ["climate.hall"] },
      },
    ]);
    expect(
      lower({
        kind: "alarm_control_panel",
        command: "arm",
        entityIds: ["alarm_control_panel.home"],
        value: { mode: "armed_away", code: "1234" },
      }),
    ).toEqual([
      {
        domain: "alarm_control_panel",
        service: "alarm_arm_away",
        data: { code: "1234" },
        target: { entity_id: ["alarm_control_panel.home"] },
      },
    ]);
    expect(
      lower({ kind: "fan", command: "direction", entityIds: ["fan.loft"], value: "reverse" }),
    ).toEqual([
      {
        domain: "fan",
        service: "set_direction",
        data: { direction: "reverse" },
        target: { entity_id: ["fan.loft"] },
      },
    ]);
  });

  test("a helper read as a kind keeps its own services", () => {
    expect(
      lower({
        kind: "switch",
        command: "power",
        entityIds: ["switch.kettle", "input_boolean.guest"],
        value: true,
      }),
    ).toEqual([
      { domain: "switch", service: "turn_on", target: { entity_id: ["switch.kettle"] } },
      {
        domain: "input_boolean",
        service: "turn_on",
        target: { entity_id: ["input_boolean.guest"] },
      },
    ]);
    expect(lower({ kind: "scene", command: "press", entityIds: ["script.night"] })).toEqual([
      { domain: "script", service: "turn_on", target: { entity_id: ["script.night"] } },
    ]);
  });

  test("colour and kelvin lower inside their spans", () => {
    expect(
      lower({ kind: "light", command: "color", entityIds: ["light.a"], value: { h: 360, s: 0 } }),
    ).toEqual([
      {
        domain: "light",
        service: "turn_on",
        data: { hs_color: [360, 0] },
        target: { entity_id: ["light.a"] },
      },
    ]);
    expect(
      lower({ kind: "light", command: "colorTemp", entityIds: ["light.a"], value: 2700 }),
    ).toEqual([
      {
        domain: "light",
        service: "turn_on",
        data: { color_temp_kelvin: 2700 },
        target: { entity_id: ["light.a"] },
      },
    ]);
  });

  test("a value the word does not take, or an entity of another kind, lowers to nothing", () => {
    const unsupported = { kind: "unsupported" } as const;
    expect(lower({ kind: "light", command: "level", entityIds: ["light.a"], value: "40" })).toEqual(
      unsupported,
    );
    expect(lower({ kind: "light", command: "level", entityIds: ["light.a"], value: 140 })).toEqual(
      unsupported,
    );
    expect(
      lower({ kind: "light", command: "power", entityIds: ["lock.door"], value: true }),
    ).toEqual(unsupported);
    expect(lower({ kind: "light", command: "power", entityIds: [], value: true })).toEqual(
      unsupported,
    );
    expect(
      lower({
        kind: "alarm_control_panel",
        command: "arm",
        entityIds: ["alarm_control_panel.home"],
        value: { mode: "trigger" },
      }),
    ).toEqual(unsupported);
    expect(
      lower({
        kind: "media_player",
        command: "repeat",
        entityIds: ["media_player.den"],
        value: "x",
      }),
    ).toEqual(unsupported);
    for (const value of [
      { h: 400, s: 50 },
      { h: 30, s: 101 },
      { h: -1, s: 0 },
    ]) {
      expect(lower({ kind: "light", command: "color", entityIds: ["light.a"], value })).toEqual(
        unsupported,
      );
    }
    for (const value of [0, 500, 20_000, Number.POSITIVE_INFINITY]) {
      expect(lower({ kind: "light", command: "colorTemp", entityIds: ["light.a"], value })).toEqual(
        unsupported,
      );
    }
    expect(
      lower({ kind: "number", command: "value", entityIds: ["number.limit"], value: Number.NaN }),
    ).toEqual(unsupported);
  });
});

describe("the adapter's reads", () => {
  test("kindOf reads aliases first, then the prefix the pattern reads", () => {
    expect(homeAssistantAdapter.kindOf("input_boolean.guest")).toBe("switch");
    expect(homeAssistantAdapter.kindOf("script.night")).toBe("scene");
    expect(homeAssistantAdapter.kindOf("light.porch")).toBe("light");
    expect(homeAssistantAdapter.kindOf("automation.morning")).toBeUndefined();
    expect(homeAssistantAdapter.kindOf("sensor:external_stat")).toBeUndefined();
    expect(homeAssistantAdapter.kindOf("input_boolean")).toBeUndefined();
  });

  test("readState owns the two words Home Assistant uses for no reading", () => {
    expect(homeAssistantAdapter.readState("unavailable")).toEqual({
      state: null,
      reach: "offline",
    });
    expect(homeAssistantAdapter.readState("unknown")).toEqual({ state: null, reach: "online" });
    expect(homeAssistantAdapter.readState("on")).toEqual({ state: "on", reach: "online" });
  });

  test("the command deadline and the state attributes", () => {
    expect(homeAssistantAdapter.commandDeadlineMs).toBe(5_000);
    expect(stateAttribute("climate", "activity")).toBe("hvac_action");
    expect(stateAttribute("fan", "preset")).toBe("preset_mode");
    expect(stateAttribute("humidifier", "mode")).toBe("mode");
    expect(stateAttribute("climate", "mode")).toBeUndefined();
    expect(stateAttribute("water_heater", "mode")).toBeUndefined();
  });
});

describe("covers whose slats only open and close", () => {
  test("tilt lowers to close or open the slats when the host says there is no tilt position", () => {
    const facts = { steppedTilt: ["cover.blind"] };
    const blind = (value: number) =>
      lower({ kind: "cover", command: "tilt", entityIds: ["cover.blind"], value, facts });
    expect(blind(0)).toEqual([
      { domain: "cover", service: "close_cover_tilt", target: { entity_id: ["cover.blind"] } },
    ]);
    expect(blind(100)).toEqual([
      { domain: "cover", service: "open_cover_tilt", target: { entity_id: ["cover.blind"] } },
    ]);
    expect(blind(40)).toEqual({ kind: "unsupported" });
    expect(
      lower({ kind: "cover", command: "tilt", entityIds: ["cover.shade"], value: 40, facts }),
    ).toEqual([
      {
        domain: "cover",
        service: "set_cover_tilt_position",
        data: { tilt_position: 40 },
        target: { entity_id: ["cover.shade"] },
      },
    ]);
  });

  test("stop also stops slats that can stop", () => {
    expect(
      lower({
        kind: "cover",
        command: "stop",
        entityIds: ["cover.blind", "cover.gate"],
        facts: { stopsTilt: ["cover.blind"] },
      }),
    ).toEqual([
      {
        domain: "cover",
        service: "stop_cover",
        target: { entity_id: ["cover.blind", "cover.gate"] },
      },
      { domain: "cover", service: "stop_cover_tilt", target: { entity_id: ["cover.blind"] } },
    ]);
  });
});

describe("players that play together", () => {
  const DEN = "media_player.den";
  const KITCHEN = "media_player.kitchen";
  const LOFT = "media_player.loft";
  const BATH = "media_player.bath";
  const link = (entityIds: string[], value: unknown, ...groups: string[][]) =>
    lower({
      kind: "media_player",
      command: "members",
      entityIds,
      value,
      ...(groups.length > 0 && {
        facts: { groups: Object.fromEntries(groups.map((group, i) => [entityIds[i], group])) },
      }),
    });
  const join = (leader: string, others: string[]) => ({
    domain: "media_player",
    service: "join",
    data: { group_members: others },
    target: { entity_id: [leader] },
  });
  const leave = (id: string) => ({
    domain: "media_player",
    service: "unjoin",
    target: { entity_id: [id] },
  });

  test("a player on its own takes the others in", () => {
    expect(link([DEN], [DEN, KITCHEN, LOFT], [DEN])).toEqual([join(DEN, [KITCHEN, LOFT])]);
    expect(link([DEN], [DEN, KITCHEN])).toEqual([join(DEN, [KITCHEN])]);
  });

  test("a player added from one that follows joins the leader, so the music keeps playing", () => {
    expect(link([KITCHEN], [DEN, KITCHEN, LOFT], [DEN, KITCHEN])).toEqual([
      join(DEN, [KITCHEN, LOFT]),
    ]);
  });

  test("a player left out leaves by itself, the leader too", () => {
    expect(link([DEN], [DEN, KITCHEN], [DEN, KITCHEN, LOFT])).toEqual([leave(LOFT)]);
    expect(link([KITCHEN], [KITCHEN, LOFT], [DEN, KITCHEN, LOFT])).toEqual([leave(DEN)]);
  });

  test("players leave one call after another, so each reads the group the last one left", () => {
    expect(link([DEN], [DEN], [DEN, KITCHEN, LOFT])).toEqual([leave(KITCHEN), leave(LOFT)]);
  });

  test("a swap takes the new player in before the old one leaves", () => {
    expect(link([DEN], [DEN, LOFT], [DEN, KITCHEN])).toEqual([join(DEN, [LOFT]), leave(KITCHEN)]);
  });

  test("a follower that swaps its leader for another player leaves, and the rest play on", () => {
    expect(link([KITCHEN], [KITCHEN, BATH], [DEN, KITCHEN, LOFT])).toEqual([
      leave(KITCHEN),
      join(KITCHEN, [BATH]),
    ]);
    expect(link([KITCHEN], [LOFT, BATH], [DEN, KITCHEN, LOFT])).toEqual([
      leave(KITCHEN),
      join(KITCHEN, [LOFT, BATH]),
    ]);
  });

  test("with nobody named, the player asked leaves and the rest play on", () => {
    expect(link([KITCHEN], [], [DEN, KITCHEN, LOFT])).toEqual([leave(KITCHEN)]);
    expect(link([KITCHEN], [], [DEN, KITCHEN])).toEqual([leave(KITCHEN)]);
    expect(link([DEN], [], [DEN, KITCHEN])).toEqual([leave(DEN)]);
  });

  test("several players asked to leave each leave the group they are in", () => {
    expect(link([DEN, KITCHEN], [], [DEN], [KITCHEN, LOFT])).toEqual([leave(KITCHEN)]);
    expect(link([DEN, KITCHEN], [], [DEN, LOFT], [KITCHEN])).toEqual([leave(DEN)]);
  });

  test("the player asked plays along, named or not", () => {
    expect(link([DEN], [KITCHEN], [DEN])).toEqual([join(DEN, [KITCHEN])]);
    expect(link([DEN], [KITCHEN, KITCHEN], [DEN])).toEqual([join(DEN, [KITCHEN])]);
  });

  test("a group that already stands needs no call", () => {
    expect(link([DEN], [KITCHEN, DEN], [DEN, KITCHEN])).toEqual([]);
    expect(link([DEN], [], [DEN])).toEqual([]);
  });

  test("only a list of players lowers", () => {
    for (const value of [undefined, null, KITCHEN, {}, [KITCHEN, 4], ["light.a"], ["kitchen"]]) {
      expect(link([DEN], value, [DEN])).toEqual({ kind: "unsupported" });
    }
  });
});
