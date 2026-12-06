/**
 * Service calls and commands
 *
 * Type-safe wrappers for Home Assistant service calls and commands.
 *
 * @packageDocumentation
 */

import type { Domain, ServiceCall, ServiceName, WsCommandType } from "@glasshome/ha-types";
import type { EntityId } from "../core/types";
import { dataSource } from "../core/data-source";
import type { ServiceTarget } from "./types";
import { privilegedConn } from "../core/privileged-conn";

// ============================================
// SERVICE CALLS
// ============================================

/**
 * Call a Home Assistant service
 */
export async function callService<D extends Domain, S extends ServiceName<D>>(
  domain: D,
  service: S,
  serviceData: ServiceCall<D, S> = {} as ServiceCall<D, S>,
  target: ServiceTarget = {},
): Promise<void> {
  await dataSource().callService(domain, service, serviceData, target);
}

// HA rejects with plain `{ code, message }` objects, not Error instances.
export function messageOf(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error) {
    const { message } = error;
    if (typeof message === "string" && message) return message;
  }
  return String(error);
}

// ============================================
// COMMON SERVICE SHORTCUTS
// ============================================

/**
 * Turn on entity or entities
 */
export async function turnOn(
  entityId: EntityId | EntityId[],
  serviceData: Record<string, unknown> = {},
): Promise<void> {
  const firstEntityId = Array.isArray(entityId) ? entityId[0] : entityId;
  if (!firstEntityId) {
    throw new Error("Entity ID is required");
  }
  const domain = firstEntityId.split(".")[0];
  if (!domain) {
    throw new Error(`Invalid entity ID: ${firstEntityId}`);
  }

  await callService(domain as Domain, "turn_on", serviceData, { entity_id: entityId });
}

/**
 * Turn off entity or entities
 */
export async function turnOff(
  entityId: EntityId | EntityId[],
  serviceData: Record<string, unknown> = {},
): Promise<void> {
  const firstEntityId = Array.isArray(entityId) ? entityId[0] : entityId;
  if (!firstEntityId) {
    throw new Error("Entity ID is required");
  }
  const domain = firstEntityId.split(".")[0];
  if (!domain) {
    throw new Error(`Invalid entity ID: ${firstEntityId}`);
  }

  await callService(domain as Domain, "turn_off", serviceData, { entity_id: entityId });
}

/**
 * Toggle entity or entities
 */
export async function toggle(
  entityId: EntityId | EntityId[],
  serviceData: Record<string, unknown> = {},
): Promise<void> {
  const firstEntityId = Array.isArray(entityId) ? entityId[0] : entityId;
  if (!firstEntityId) {
    throw new Error("Entity ID is required");
  }
  const domain = firstEntityId.split(".")[0];
  if (!domain) {
    throw new Error(`Invalid entity ID: ${firstEntityId}`);
  }

  await callService(domain as Domain, "toggle", serviceData, { entity_id: entityId });
}

export async function sendCommand<T = unknown>(command: {
  type: WsCommandType | (string & {});
  [key: string]: unknown;
}): Promise<T> {
  const connection = privilegedConn();

  if (!connection) {
    throw new Error("Not connected");
  }

  try {
    return await connection.sendMessagePromise<T>(command);
  } catch (error) {
    throw new Error(`Command failed: ${messageOf(error)}`);
  }
}
