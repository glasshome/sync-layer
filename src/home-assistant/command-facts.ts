import type { CommandFacts, EntityCommandRpc } from "../commands/types";
import { state } from "../core/store";
import { hasBit, num } from "./attributes";

const TILT = { open: 16, close: 32, stop: 64, position: 128 } as const;

const featuresOf = (id: string) => num(state.entities[id]?.attributes?.supported_features) ?? 0;

/** The command with what the home's records say of its targets, in place of anything a widget sent. */
export function withCommandFacts(rpc: EntityCommandRpc): EntityCommandRpc {
  const { facts: _sent, ...asked } = rpc;
  if (rpc.kind !== "cover") return asked;
  const steppedTilt = rpc.entityIds.filter((id) => {
    const f = featuresOf(id);
    return !hasBit(f, TILT.position) && hasBit(f, TILT.open) && hasBit(f, TILT.close);
  });
  const stopsTilt = rpc.entityIds.filter((id) => hasBit(featuresOf(id), TILT.stop));
  const facts: CommandFacts = { steppedTilt, stopsTilt };
  return { ...asked, facts };
}
