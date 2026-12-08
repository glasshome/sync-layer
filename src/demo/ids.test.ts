import { DEMO_HOME_IDS } from "@glasshome/widget-contract/demo-home";
import { expect, test } from "bun:test";
import { DEMO_ENTITY_IDS } from "./ids";

test("the demo home keeps every id the widget contract freezes", () => {
  const present = new Set<string>(DEMO_ENTITY_IDS);
  expect(DEMO_HOME_IDS.filter((id) => !present.has(id))).toEqual([]);
});
