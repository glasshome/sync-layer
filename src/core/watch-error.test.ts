import { expect, test } from "bun:test";
import { watchError } from "./watch-error";

test("a source error keeps its kind; anything else reads failed (R-70)", () => {
  expect(watchError(Object.assign(new Error("refused"), { kind: "refused" }))).toEqual({
    kind: "refused",
  });
  expect(watchError(new Error("socket closed"))).toEqual({ kind: "failed" });
  expect(watchError("boom")).toEqual({ kind: "failed" });
  expect(watchError(null)).toEqual({ kind: "failed" });
  expect(watchError({ kind: 7 })).toEqual({ kind: "failed" });
});
