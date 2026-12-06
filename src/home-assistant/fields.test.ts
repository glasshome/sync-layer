import { describe, expect, test } from "bun:test";
import type { HassEntity } from "../core/types";
import { buildEntityView, rawEntityView } from "../entities/views";
import { rawEntityViewOf } from "./fields";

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
