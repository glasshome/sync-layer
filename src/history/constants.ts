/**
 * History Constants
 *
 * Constants and utilities for history fetching and processing.
 * Based on Home Assistant frontend implementation.
 *
 * @packageDocumentation
 */

import { state } from "../core/store";
import type { EntityId } from "../core/types";
import { extractDomain } from "../core/types";

// ============================================
// DOMAIN CONSTANTS
// ============================================

const NEED_ATTRIBUTE_DOMAINS = [
  "climate",
  "humidifier",
  "input_datetime",
  "water_heater",
  "person",
  "device_tracker",
] as const;

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Check if an entity needs attributes in history response
 */
export function entityIdHistoryNeedsAttributes(entityId: EntityId): boolean {
  const domain = extractDomain(entityId);

  if (!state.entities[entityId]) {
    return (NEED_ATTRIBUTE_DOMAINS as readonly string[]).includes(domain);
  }

  return (NEED_ATTRIBUTE_DOMAINS as readonly string[]).includes(domain);
}
