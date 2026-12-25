import { createSignal } from "solid-js";
import type * as Provider from "./demo-provider";

export type { DemoClockOption, DemoHouseOptions } from "./demo-provider";
export { DEMO_ENTITY_IDS, type DemoEntityId } from "./ids";

// Loaded with the first demo: every home's page imports this entry, and only a demo needs the house and its pictures.
let demo: typeof Provider | undefined;
let ends = 0;
// What readers were last told; the answer itself is the house's, so a read right after a change is already true.
const [told, tell] = createSignal(false);
const isOn = (): boolean => demo?.isDemoMode() ?? false;

/** Starts on the loaded house, unless the demo ended while it was loading. */
async function onceLoaded(start: (house: typeof Provider) => Promise<void>): Promise<void> {
  const asked = ends;
  demo = await import("./demo-provider");
  if (ends !== asked) return;
  await start(demo);
  tell(isOn());
}

/** Whether a demo is running; a memo or effect that reads it hears the start and the end. */
export function isDemoMode(): boolean {
  told();
  return isOn();
}

export function loadDemoHouse(opts: Provider.DemoHouseOptions): Promise<void> {
  return onceLoaded((house) => house.loadDemoHouse(opts));
}

export function unloadDemoData(): void {
  ends += 1;
  demo?.unloadDemoData();
  tell(false);
}

export function resetDemo(): Promise<void> {
  return onceLoaded((house) => house.resetDemo());
}
