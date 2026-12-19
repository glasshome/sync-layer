import type { Kind } from "@glasshome/widget-contract";
import type { EntityRef } from "../core/types";

/** The entity id a watch hook's target names; an empty ref or `undefined` names none. */
export function entityIdOf(target: string | EntityRef<Kind> | undefined): string {
  return typeof target === "string" ? target : (target?.[0] ?? "");
}
