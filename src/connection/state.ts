import { state } from "../core/store";

/**
 * Check if currently connected
 */
export function isConnected(): boolean {
  return state.connectionState === "connected";
}

/**
 * Get the connection's connected flag, for a connection indicator in the UI.
 */
export function getConnectionState(): boolean {
  return state.connectionState === "connected";
}
