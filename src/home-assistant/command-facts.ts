import { commandEntities } from "../commands/entities";
import type { CommandFacts, EntityCommandRpc } from "../commands/types";
import { state } from "../core/store";
import { hasBit, num } from "./attributes";
import { groupOf } from "./player-links";

const TILT = { open: 16, close: 32, stop: 64, position: 128 } as const;

const featuresOf = (id: string) => num(state.entities[id]?.attributes?.supported_features) ?? 0;

function slatFacts(ids: readonly string[]): CommandFacts {
  return {
    steppedTilt: ids.filter((id) => {
      const f = featuresOf(id);
      return !hasBit(f, TILT.position) && hasBit(f, TILT.open) && hasBit(f, TILT.close);
    }),
    stopsTilt: ids.filter((id) => hasBit(featuresOf(id), TILT.stop)),
  };
}

function groupFacts(ids: readonly string[]): CommandFacts {
  return {
    groups: Object.fromEntries(
      ids.map((id) => [id, groupOf(id, state.entities[id]?.attributes ?? {})]),
    ),
  };
}

function factsOf(asked: EntityCommandRpc): CommandFacts | undefined {
  if (asked.kind === "cover") return slatFacts(asked.entityIds);
  return asked.command === "members" ? groupFacts(commandEntities(asked)) : undefined;
}

/** The command with what the home's records say of its targets, in place of anything a widget sent. */
export function withCommandFacts(rpc: EntityCommandRpc): EntityCommandRpc {
  const { facts: _sent, ...asked } = rpc;
  const facts = factsOf(asked);
  return facts ? { ...asked, facts } : asked;
}
