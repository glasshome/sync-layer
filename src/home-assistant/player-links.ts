import { type Attributes, texts } from "./attributes";
import { kindOf } from "./reading";

/** Everyone a player plays with, itself included and the leader first. Home Assistant may list nobody for a player on its own, and may name speakers it does not hold. */
export function groupOf(id: string, a: Attributes): readonly string[] {
  const listed = texts(a.group_members)?.filter((m) => kindOf(m) === "media_player") ?? [];
  return listed.includes(id) ? listed : [id, ...listed];
}
