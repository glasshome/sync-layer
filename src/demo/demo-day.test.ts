import { createManualClock } from "@glasshome/widget-contract/clock";
import { afterEach, describe, expect, test } from "bun:test";
import { state } from "../core/store";
import { loadDemoHouse, parseDemoOverrides, unloadDemoData } from "./demo-provider";

const MONDAY_NOON = "?demo-time=12:00&demo-seed=1&demo-speed=600";
const PINNED = `${MONDAY_NOON}&demo-day=2026-12-28`;
/** A winter Monday, a Saturday and a summer Wednesday. */
const DATES = ["2026-12-28T09:12:00Z", "2027-02-06T17:40:00Z", "2027-07-14T06:05:00Z"];
const INSTANT = /\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})/g;

/** What each device says, ten of its minutes at a time, over four hours of a page open on `date`: instants as their distance from the start. */
async function fourHours(date: string, search: string): Promise<string[]> {
  const time = createManualClock(Date.parse(date));
  await loadDemoHouse({ clock: "live", search, time });
  const startMs = Date.parse(state.entities["light.hallway"]?.last_changed ?? "");
  const said = new Map<string, string>();
  const lines: string[] = [];
  for (let second = 0; second <= 24; second++) {
    for (const [id, entity] of Object.entries(state.entities)) {
      const words = `${entity.state} ${JSON.stringify(entity.attributes)}`.replace(
        INSTANT,
        (at) => `start+${Math.round((Date.parse(at) - startMs) / 60_000)}`,
      );
      if (said.get(id) === words) continue;
      said.set(id, words);
      lines.push(`${second} ${id} ${words}`);
    }
    await time.advance(1000);
  }
  unloadDemoData();
  return lines;
}

describe("a demo home told which day to live", () => {
  afterEach(unloadDemoData);

  test("does the same thing at the same minute, whatever the date", async () => {
    const days: string[][] = [];
    for (const date of DATES) days.push(await fourHours(date, PINNED));
    const first = days[0] ?? [];
    expect(first.some((line) => /^[1-9]\d* light\./.test(line))).toBe(true);
    for (const day of days) expect(day).toEqual(first);
  });

  test("follows the date without one", async () => {
    const [monday, saturday] = DATES;
    expect(await fourHours(monday ?? "", MONDAY_NOON)).not.toEqual(
      await fourHours(saturday ?? "", MONDAY_NOON),
    );
  });

  test("keeps its instants on the day the page is open", async () => {
    const time = createManualClock(Date.parse(DATES[2] ?? ""));
    await loadDemoHouse({ clock: "live", search: PINNED, time });
    expect(state.entities["light.hallway"]?.last_changed).toStartWith("2027-07-14");
  });

  test("takes a day only", () => {
    const now = Date.parse("2026-06-21T08:00:00Z");
    expect(parseDemoOverrides("?demo-day=2026-12-28", "UTC", now)).toEqual({ day: "2026-12-28" });
    expect(parseDemoOverrides("?demo-day=2026-13-40", "UTC", now)).toEqual({});
    expect(parseDemoOverrides("?demo-day=monday", "UTC", now)).toEqual({});
  });
});
