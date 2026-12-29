import { COMMANDS } from "@glasshome/widget-contract";
import type { EntityCommandRpc } from "./types";

export const isIds = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((id) => typeof id === "string");

/** Every entity a command acts on: its targets, the ids its value names, and the groups the home says it changes. */
export function commandEntities({ command, entityIds, value, facts }: EntityCommandRpc): string[] {
  const named =
    Object.hasOwn(COMMANDS, command) && COMMANDS[command].value === "entities"
      ? [...(isIds(value) ? value : []), ...Object.values(facts?.groups ?? {}).flat()]
      : [];
  return [...new Set([...entityIds, ...named])];
}
