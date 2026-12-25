import type { Kind, Reach } from "@glasshome/widget-contract";
import type { EntityCommandRpc } from "../commands/types";
import type { EntityView, RawEntityView } from "../core/types";
import type { ServiceCallShape } from "../worker/enforcement";
import { lowerCommand, UNSUPPORTED } from "./commands";
import type { HassEntity } from "../core/types";
import type { SunReading } from "../home/daylight";
import { sunReading } from "./fields";
import { kindOf, readState } from "./reading";
import type { ViewFacts } from "./abilities";
import { toEntityView } from "./view";

export { stateAttribute } from "./fields";

export const homeAssistantAdapter: {
  kindOf(id: string): Kind | undefined;
  readState(state: string): { state: string | null; reach: Reach };
  toEntityView(raw: RawEntityView, home?: ViewFacts): EntityView;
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
