import { afterEach, expect, test } from "bun:test";
import { createEffect, createRoot, flush } from "solid-js";
import { state } from "../core/store";
import { isDemoMode, loadDemoHouse, resetDemo, unloadDemoData } from "./index";

const PINNED = { clock: { pinned: "2026-06-21T12:00:00Z", seed: 1 } } as const;

function homeShown(): boolean {
  flush();
  return "weather.home" in state.entities;
}

afterEach(() => unloadDemoData());

test("a demo is on from its start to its end", async () => {
  expect([isDemoMode(), homeShown()]).toEqual([false, false]);

  await loadDemoHouse(PINNED);
  expect([isDemoMode(), homeShown()]).toEqual([true, true]);

  unloadDemoData();
  expect([isDemoMode(), homeShown()]).toEqual([false, false]);
});

test("starting over leaves a demo on", async () => {
  await loadDemoHouse(PINNED);
  await resetDemo();
  expect([isDemoMode(), homeShown()]).toEqual([true, true]);
});

test("a demo ended while its house still loads stays off", async () => {
  const starting = loadDemoHouse(PINNED);
  unloadDemoData();
  await starting;
  expect([isDemoMode(), homeShown()]).toEqual([false, false]);
});

test("a demo ended and started again while it loads is on", async () => {
  const first = loadDemoHouse(PINNED);
  unloadDemoData();
  await Promise.all([first, loadDemoHouse(PINNED)]);
  expect([isDemoMode(), homeShown()]).toEqual([true, true]);
});

test("whoever follows the demo hears its start and its end", async () => {
  const heard: boolean[] = [];
  const stop = createRoot((dispose) => {
    createEffect(isDemoMode, (on) => {
      heard.push(on);
    });
    return dispose;
  });
  flush();
  await loadDemoHouse(PINNED);
  flush();
  unloadDemoData();
  flush();
  stop();
  expect(heard).toEqual([false, true, false]);
});
