import { expect, test } from "bun:test";
import type { EntityView } from "./types";

type Is<T extends true> = T;
export type NameIsString = Is<EntityView["name"] extends string ? true : false>;
export type FriendlyNameIsResolved = Is<null extends EntityView["friendlyName"] ? false : true>;
export type TranslationKeyIsOptional = Is<
  undefined extends EntityView["translationKey"] ? true : false
>;

test("the root exports no raw HA entity", async () => {
  const root = await import("../index");
  expect(root).not.toHaveProperty("extractDomain");
});
