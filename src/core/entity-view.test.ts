import { expect, test } from "bun:test";
import { flush } from "solid-js";
import { buildAreaView } from "../entities/area-views";
import { hassMediaUrl } from "../home-assistant/media-url";
import { resetStore, setState } from "./store";
import type { EntityView, RawEntityView } from "./types";

type Is<T extends true> = T;
export type NameIsString = Is<EntityView["name"] extends string ? true : false>;
export type FriendlyNameIsResolved = Is<null extends EntityView["friendlyName"] ? false : true>;
export type TranslationKeyIsOptional = Is<
  undefined extends RawEntityView["translationKey"] ? true : false
>;

test("the root exports no raw HA entity", async () => {
  const root = await import("../index");
  expect(root).not.toHaveProperty("extractDomain");
});

test("an area's picture reads as a loadable URL (R-53)", () => {
  setState((s) => {
    s.hassUrl = "http://ha.local:8123";
    s.areas = {
      hall: {
        id: "hall",
        name: "Hall",
        normalized_name: "hall",
        created_at: "",
        modified_at: "",
        aliases: [],
        floor_id: null,
        humidity_entity_id: null,
        icon: null,
        labels: [],
        picture: "/api/image/serve/abc/512x512",
        temperature_entity_id: null,
      },
    };
  });
  flush();
  expect(buildAreaView("hall").picture).toBe(hassMediaUrl("/api/image/serve/abc/512x512") ?? null);
  expect(buildAreaView("hall").picture).toBe("http://ha.local:8123/api/image/serve/abc/512x512");
  resetStore();
});
