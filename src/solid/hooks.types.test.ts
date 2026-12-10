import { expect, expectTypeOf, test } from "bun:test";
import type { Accessor } from "solid-js";
import type { StateOf } from "@glasshome/widget-contract";
import type { EntityList, EntityRef, EntityView, OtherEntityView, WatchError } from "../core/types";
import type { CalendarEventsData } from "../calendar/types";
import type { WeatherForecastsData } from "../weather/types";
import {
  type StatisticsResource,
  useCalendarEvents,
  useEntities,
  useEntity,
  useForecast,
} from "./hooks";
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
declare const lamps: EntityList<"light">;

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

function viewChecks() {
  expectTypeOf(useEntity(() => lamp)).toEqualTypeOf<Accessor<EntityView<"light"> | undefined>>();
  const e = useEntity(() => lamp)();
  // @ts-expect-error "of" is not a light state
  void (e?.state === "of");
  // @ts-expect-error attributes left the main view
  void e?.attributes;
  if (e && e.state !== null) expectTypeOf(e.state).toEqualTypeOf<StateOf<"light">>();
  // @ts-expect-error a light's state is never unavailable; reach says so
  void (e?.state === "unavailable");
  expectTypeOf<EntityView<"light">["reach"]>().toEqualTypeOf<"online" | "asleep" | "offline">();
  // @ts-expect-error the view says kind (R-68)
  void e?.domain;
  expectTypeOf<NonNullable<EntityView<"camera">["stream"]>["mjpeg"]>().toEqualTypeOf<
    string | undefined
  >();
  expectTypeOf(useEntities(() => lamps)).toEqualTypeOf<Accessor<readonly EntityView<"light">[]>>();
  expectTypeOf(useEntity(() => "light.kitchen")).toEqualTypeOf<Accessor<EntityView | undefined>>();
  // @ts-expect-error a bare id is wrapped in an accessor (migrate C-entity-target)
  useEntity("light.kitchen");
  expectTypeOf<EntityView["kind"]>().toEqualTypeOf<string>();
  expectTypeOf<EntityView<"light">["kind"]>().toEqualTypeOf<"light">();
  expectTypeOf<Extract<EntityView, { on: false }>>().toMatchTypeOf<OtherEntityView>();
}

test("the hook types hold", () => {
  expect(typeof typeChecks).toBe("function");
  expect(typeof viewChecks).toBe("function");
});
