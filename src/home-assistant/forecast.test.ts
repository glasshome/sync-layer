import { describe, expect, test } from "bun:test";
import { closeForecast } from "./forecast";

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
