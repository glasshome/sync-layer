import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { HA_WORDS } from "./words";

const SRC = join(import.meta.dir, "..");
const ALLOWED = [
  "home-assistant/",
  // The demo house plays a Home Assistant: its entities carry Home Assistant's own attributes.
  "demo/",
  // The privileged lane's call speaks Home Assistant's service shape.
  "commands/service.ts",
  // home-assistant-js-websocket's auth object; the relay holds the real token.
  "worker/proxy-auth.ts",
];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const fenced = sources(SRC)
  .map((path) => relative(SRC, path))
  .filter((path) => !ALLOWED.some((allowed) => path.startsWith(allowed)));

const wordPatterns = HA_WORDS.map((word) => ({
  word,
  pattern: new RegExp(`(?<![A-Za-z0-9_])${word}\\b`),
}));

describe("Home Assistant fence", () => {
  test("only the Home Assistant adapter names a Home Assistant key or service", () => {
    const found = fenced.flatMap((path) => {
      const text = readFileSync(join(SRC, path), "utf8");
      return wordPatterns
        .filter(({ pattern }) => pattern.test(text))
        .map(({ word }) => `${path}: ${word}`);
    });
    expect(found).toEqual([]);
  });
});
