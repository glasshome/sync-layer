import {
  ENTITY_ID_PATTERN,
  isKind,
  KIND_ALIASES,
  type Kind,
  type Reach,
} from "@glasshome/widget-contract";
import type { EntityCommandRpc } from "../commands/types";
import type { EntityView, RawEntityView } from "../core/types";
import type { ServiceCallShape } from "../worker/enforcement";
import { lowerCommand, UNSUPPORTED } from "./commands";
import type { HassEntity } from "../core/types";
import type { SunReading } from "../home/daylight";
import { sunReading, toEntityView } from "./fields";

export { stateAttribute } from "./fields";

function kindOf(id: string): Kind | undefined {
  const prefix = ENTITY_ID_PATTERN.exec(id)?.groups?.prefix;
  if (prefix === undefined) return undefined;
  if (Object.hasOwn(KIND_ALIASES, prefix)) return KIND_ALIASES[prefix];
  return isKind(prefix) ? prefix : undefined;
}

function readState(state: string): { state: string | null; reach: Reach } {
  if (state === "unavailable") return { state: null, reach: "offline" };
  if (state === "unknown") return { state: null, reach: "online" };
  return { state, reach: "online" };
}

export const homeAssistantAdapter: {
  kindOf(id: string): Kind | undefined;
  readState(state: string): { state: string | null; reach: Reach };
  toEntityView(raw: RawEntityView): EntityView;
  lowerCommand(rpc: EntityCommandRpc): readonly ServiceCallShape[] | typeof UNSUPPORTED;
  sunReading(row: HassEntity | undefined): SunReading | undefined;
  commandDeadlineMs: number;
} = Object.freeze({
  kindOf,
  readState,
  toEntityView,
  lowerCommand: (rpc: EntityCommandRpc) => lowerCommand(rpc, kindOf),
  sunReading,
  commandDeadlineMs: 5_000,
});
