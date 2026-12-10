import {
  ENTITY_ID_PATTERN,
  isKind,
  KIND_ALIASES,
  type Kind,
  ON_MEANING,
  type Reach,
} from "@glasshome/widget-contract";

export function kindOf(id: string): Kind | undefined {
  const prefix = ENTITY_ID_PATTERN.exec(id)?.groups?.prefix;
  if (prefix === undefined) return undefined;
  if (Object.hasOwn(KIND_ALIASES, prefix)) return KIND_ALIASES[prefix];
  return isKind(prefix) ? prefix : undefined;
}

export function readState(state: string): { state: string | null; reach: Reach } {
  if (state === "unavailable") return { state: null, reach: "offline" };
  if (state === "unknown") return { state: null, reach: "online" };
  return { state, reach: "online" };
}

/** A kind with no row is never on; a `{ except }` row is on for any state outside it. */
export function isOn(kind: Kind, state: string | null, reach: Reach): boolean {
  if (reach === "offline" || state === null) return false;
  const row: readonly string[] | { readonly except: readonly string[] } | undefined = Object.hasOwn(
    ON_MEANING,
    kind,
  )
    ? ON_MEANING[kind]
    : undefined;
  if (row === undefined) return false;
  return "except" in row ? !row.except.includes(state) : row.includes(state);
}
