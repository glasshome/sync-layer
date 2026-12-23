import { describe, expect, test } from "bun:test";
import { closeForecast, daysFromHalves } from "./forecast";

describe("closeForecast", () => {
  test("a daily row reads Home Assistant's templow as the day's low", () => {
    expect(
      closeForecast({
        datetime: "d",
        temperature: 22,
        templow: 15,
        precipitation_probability: 60,
        condition: "rainy",
      }),
    ).toStrictEqual({
      datetime: "d",
      temperature: 22,
      temp_low: 15,
      precipitation_probability: 60,
      condition: "rainy",
    });
  });

  test("a reading Home Assistant sends as null is absent", () => {
    expect(closeForecast({ datetime: "d", temperature: null, templow: 4 })).toStrictEqual({
      datetime: "d",
      temp_low: 4,
    });
  });

  test("a night row's temperature is not called a high", () => {
    expect(closeForecast({ datetime: "n", temperature: 9, is_daytime: false })).toStrictEqual({
      datetime: "n",
      temperature: 9,
    });
  });
});

describe("a wind bearing", () => {
  const bearing = (wind_bearing: number | string | null) =>
    closeForecast({ datetime: "d", wind_bearing }).wind_bearing;

  test("reads a compass word as its degrees", () => {
    expect(bearing("N")).toBe(0);
    expect(bearing("NNE")).toBe(22.5);
    expect(bearing("nw")).toBe(315);
    expect(bearing(" SW ")).toBe(225);
  });

  test("reads degrees sent as a number or as text", () => {
    expect(bearing(0)).toBe(0);
    expect(bearing(270)).toBe(270);
    expect(bearing("270")).toBe(270);
  });

  test("is absent when Home Assistant sends no direction", () => {
    for (const none of [null, "", "variable"]) expect(bearing(none)).toBeUndefined();
  });
});

describe("daysFromHalves", () => {
  const day = (date: string, temperature: number | null) => ({
    datetime: `${date}T06:00:00-05:00`,
    temperature,
    is_daytime: true,
    condition: "sunny",
  });
  const night = (date: string, temperature: number, hour = "18") => ({
    datetime: `${date}T${hour}:00:00-05:00`,
    temperature,
    is_daytime: false,
    condition: "clear-night",
  });
  const read = (rows: Parameters<typeof daysFromHalves>[0]) =>
    daysFromHalves(rows)
      .map(closeForecast)
      .map((d) => [d.datetime.slice(0, 10), d.temperature, d.temp_low]);

  test("a day takes its low from the night that follows it", () => {
    expect(
      read([
        day("2026-12-23", 9),
        night("2026-12-23", 2),
        day("2026-12-24", 7),
        night("2026-12-24", -1),
      ]),
    ).toEqual([
      ["2026-12-23", 9, 2],
      ["2026-12-24", 7, -1],
    ]);
  });

  test("an evening forecast opens with today's low alone", () => {
    expect(read([night("2026-12-23", 2), day("2026-12-24", 7), night("2026-12-24", -1)])).toEqual([
      ["2026-12-23", undefined, 2],
      ["2026-12-24", 7, -1],
    ]);
  });

  test("a night that ends this morning is not a second today", () => {
    expect(
      read([night("2026-12-24", 3, "02"), day("2026-12-24", 7), night("2026-12-24", -1)]),
    ).toEqual([["2026-12-24", 7, -1]]);
  });

  test("a day's rain chance covers its night", () => {
    const wet = (row: Parameters<typeof daysFromHalves>[0][number], chance: number | null) => ({
      ...row,
      precipitation_probability: chance,
    });
    const chances = daysFromHalves([
      wet(day("2026-12-23", 9), 10),
      wet(night("2026-12-23", 2), 90),
      wet(day("2026-12-24", 7), 40),
      wet(night("2026-12-24", -1), null),
      wet(day("2026-12-25", 7), null),
    ]).map((d) => closeForecast(d).precipitation_probability);
    expect(chances).toEqual([90, 40, undefined]);
  });

  test("a last day with no night yet has a high alone", () => {
    expect(read([day("2026-12-23", 9)])).toEqual([["2026-12-23", 9, undefined]]);
  });
});
