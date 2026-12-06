import type { Command, Kind } from "@glasshome/widget-contract";

/**
 * Command types
 *
 * Type definitions for service calls and commands.
 *
 * @packageDocumentation
 */

// ============================================
// SERVICE CALL TYPES
// ============================================

/**
 * Service call target
 *
 * Defines what entities the service call should affect
 */
export interface ServiceTarget {
  /** Entity IDs */
  entity_id?: string | string[];

  /** Device IDs */
  device_id?: string | string[];

  /** Area IDs */
  area_id?: string | string[];
}

/** A GlassHome command on entities of one kind; the home's adapter lowers it after the grant check. */
export type EntityCommandRpc = {
  kind: Kind;
  command: Command;
  entityIds: readonly string[];
  value?: unknown;
};
