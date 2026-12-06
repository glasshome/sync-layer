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
