import type { WatchError } from "./types";

export function watchError(err: unknown): WatchError {
  const kind = typeof err === "object" && err !== null && "kind" in err ? err.kind : undefined;
  return { kind: typeof kind === "string" && kind !== "" ? kind : "failed" };
}
