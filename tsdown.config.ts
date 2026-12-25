import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    host: "src/host.ts",
    guest: "src/guest.ts",
    "solid/index": "src/solid/index.ts",
    "worker/worker-main": "src/worker/worker-main.ts",
    "entity-refs": "src/home-assistant/entity-refs.ts",
    "demo/index": "src/demo/index.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  fixedExtension: false,
  external: ["@glasshome/sync-layer"],
  tsconfig: "tsconfig.build.json",
});
