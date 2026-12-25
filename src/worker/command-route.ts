import { type CapabilityGrant, type Command, COMMANDS, isKind } from "@glasshome/widget-contract";
import { isIds } from "../commands/entities";
import type { CommandFacts, EntityCommandRpc } from "../commands/types";
import { type CommandVerdict, enforceCommand, type ServiceCallShape } from "./enforcement";
import type { WidgetCommandRequest, WidgetPortRequest, WidgetServiceResult } from "./protocol";

export function isCommandRequest(request: WidgetPortRequest): request is WidgetCommandRequest {
  return typeof request === "object" && request !== null && "rpc" in request;
}

const isGroups = (raw: unknown): raw is Record<string, string[]> =>
  typeof raw === "object" && raw !== null && Object.values(raw).every(isIds);

function factsOf(raw: unknown): CommandFacts | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { steppedTilt, stopsTilt, groups } = raw as Record<string, unknown>;
  return {
    ...(isIds(steppedTilt) && { steppedTilt }),
    ...(isIds(stopsTilt) && { stopsTilt }),
    ...(isGroups(groups) && { groups }),
  };
}

function commandRpc(raw: unknown): EntityCommandRpc | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { kind, command, entityIds, value, facts } = raw as Record<string, unknown>;
  if (typeof kind !== "string" || !isKind(kind)) return undefined;
  if (typeof command !== "string" || !Object.hasOwn(COMMANDS, command)) return undefined;
  if (!isIds(entityIds)) return undefined;
  const known = factsOf(facts);
  return { kind, command: command as Command, entityIds, value, ...(known && { facts: known }) };
}

export interface CommandRouteDeps {
  connected(): boolean;
  send(call: ServiceCallShape): Promise<unknown>;
  denied(verdict: Extract<CommandVerdict, { allowed: false }>, rpc: EntityCommandRpc): void;
  errorText(err: unknown): string;
}

/** Nothing reaches the home unless the predicate allowed the command and the adapter lowered it. */
export async function routeCommand(
  caps: readonly CapabilityGrant[],
  request: WidgetCommandRequest,
  deps: CommandRouteDeps,
): Promise<WidgetServiceResult> {
  const { id } = request;
  const rpc = commandRpc(request.rpc);
  if (!rpc) return { id, ok: false, code: "CAPABILITY_DENIED", message: "Malformed command" };
  const verdict = enforceCommand(caps, rpc);
  if (!verdict.allowed) {
    if (verdict.refusal === "unsupported") {
      return { id, ok: false, code: "UNSUPPORTED", message: verdict.message };
    }
    deps.denied(verdict, rpc);
    return { id, ok: false, code: "CAPABILITY_DENIED", message: verdict.message };
  }
  if (!deps.connected()) return { id, ok: false, code: "UNAVAILABLE", message: "Not connected" };
  try {
    for (const call of verdict.calls) await deps.send(call);
    return { id, ok: true };
  } catch (err) {
    return { id, ok: false, code: "ERROR", message: deps.errorText(err) };
  }
}
