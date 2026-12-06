import { expect, expectTypeOf, test } from "bun:test";
import type { Accessor } from "solid-js";
import type { EntityRef, WatchError } from "../core/types";
import type { StatisticsResource } from "./hooks";
import {
  type HistoryEvery,
  type HistoryView,
  type HistoryWindow,
  useHistory,
} from "./history-hook";

declare const maybe: HistoryWindow & { every?: HistoryEvery };
declare const meter: EntityRef<"sensor">;

function typeChecks() {
  expectTypeOf<StatisticsResource["error"]>().toEqualTypeOf<WatchError | null>();
  // @ts-expect-error a maybe-set every names no single return shape
  useHistory(() => "sensor.x", maybe);
  expectTypeOf(useHistory(() => meter)).toEqualTypeOf<Accessor<HistoryView | undefined>>();
  expectTypeOf(useHistory(() => meter, { every: "day" })).toEqualTypeOf<StatisticsResource>();
}

test("the hook types hold", () => {
  expect(typeof typeChecks).toBe("function");
});
