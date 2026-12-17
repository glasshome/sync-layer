import { DEMO_HOME_IDS, DEMO_HOME_STATES } from "@glasshome/widget-contract/demo-home";
import { expect, test } from "bun:test";
import { generateHouse } from "./house/generate";
import { HOUSE } from "./house/house";
import { DEMO_ENTITY_IDS } from "./ids";
import { KINDS } from "./kinds";
import { poseWords } from "./kinds/poses";

test("the demo home keeps every id the widget contract freezes", () => {
  const present = new Set<string>(DEMO_ENTITY_IDS);
  expect(DEMO_HOME_IDS.filter((id) => !present.has(id))).toEqual([]);
});

test("every frozen state poses in the demo home, and every frozen device that poses is listed", () => {
  const frozen = new Set(DEMO_HOME_IDS);
  const posed: Record<string, readonly string[]> = {};
  for (const device of generateHouse(HOUSE, "2026-06-21T12:00:00Z").devices) {
    const id = KINDS[device.kind].entities(device).find((e) => e.primary)?.entityId;
    const words = poseWords(device);
    if (id && frozen.has(id) && words.length > 0) posed[id] = words;
  }
  expect(posed).toEqual({ ...DEMO_HOME_STATES });
});
