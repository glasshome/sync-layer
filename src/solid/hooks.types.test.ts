import { expect, expectTypeOf, test } from "bun:test";
import type { Accessor } from "solid-js";
import type { EntityRef, WatchError } from "../core/types";
import type { CalendarEventsData } from "../calendar/types";
import type { WeatherForecastsData } from "../weather/types";
import { type StatisticsResource, useCalendarEvents, useForecast } from "./hooks";
import {
  type HistoryEvery,
  type HistoryView,
  type HistoryWindow,
  useHistory,
} from "./history-hook";

declare const maybe: HistoryWindow & { every?: HistoryEvery };
declare const meter: EntityRef<"sensor">;
declare const sky: EntityRef<"weather">;
declare const lamp: EntityRef<"light">;
declare const diary: EntityRef<"calendar">;

function typeChecks() {
  expectTypeOf<StatisticsResource["error"]>().toEqualTypeOf<WatchError | null>();
  // @ts-expect-error a maybe-set every names no single return shape
  useHistory(() => "sensor.x", maybe);
  expectTypeOf(useHistory(() => meter)).toEqualTypeOf<Accessor<HistoryView | undefined>>();
  expectTypeOf(useHistory(() => meter, { every: "day" })).toEqualTypeOf<StatisticsResource>();
  // @ts-expect-error types is required
  useForecast(() => "weather.home");
  expectTypeOf(useForecast(() => sky, ["daily"])).toEqualTypeOf<
    Accessor<WeatherForecastsData | undefined>
  >();
  // @ts-expect-error a light ref is no forecast target
  useForecast(() => lamp, ["daily"]);
  expectTypeOf(useCalendarEvents(() => diary)).toEqualTypeOf<
    Accessor<CalendarEventsData | undefined>
  >();
}

test("the hook types hold", () => {
  expect(typeof typeChecks).toBe("function");
});
