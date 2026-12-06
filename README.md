# @glasshome/sync-layer

Type-safe, reactive state synchronization layer for Home Assistant.

Provides connection management, entity querying, service calls, and reactive state via a SolidJS store — all with full TypeScript types powered by `@glasshome/ha-types`. Part of [GlassHome](https://glasshome.app), the local-first dashboard for Home Assistant.

## Install

```bash
npm install @glasshome/sync-layer @glasshome/ha-types
# or
bun add @glasshome/sync-layer @glasshome/ha-types
```

## Quick Start

```typescript
import { entity, entities, callService } from "@glasshome/sync-layer";

// The host app (GlassHome Dash) owns the Home Assistant connection: it runs the
// worker-backed bridge through `@glasshome/sync-layer/host`. Widgets only read and call.

// Query a single entity
const light = entity("light.living_room").get();

// Query multiple entities by domain
const allLights = entities().domain("light").list();

// Call a service
await callService("light", "turn_on", {
  entity_id: "light.living_room",
  brightness: 200,
});
```

## Subpath Imports

### `@glasshome/sync-layer/solid`

SolidJS hooks for reactive UI integration. Requires `solid-js` as a peer dependency.

```typescript
import {
  useEntity,
  useEntities,
  useConnection,
  useStore,
  useService,
  useToggle,
  useArea,
  useCamera,
  useEntityHistory,
  useForecast,
} from "@glasshome/sync-layer/solid";

// Reactive entity access in SolidJS components
const light = useEntity("light.living_room");
const connection = useConnection();
const toggle = useToggle("light.living_room");
```

### `@glasshome/sync-layer/testing`

Mock utilities for testing without a live Home Assistant instance.

```typescript
import {
  MockConnection,
  createEntity,
  createArea,
  createBasicFixtures,
  simulateStateChange,
  waitForConnection,
  getStoreSnapshot,
} from "@glasshome/sync-layer/testing";

const mock = new MockConnection();
await mock.connect();

simulateStateChange("light.test", { state: "on" });
```

### `@glasshome/sync-layer/demo`

Demo mode provider for loading fixture data without a real backend.

```typescript
import { loadDemoHouse, unloadDemoData, isDemoMode } from "@glasshome/sync-layer/demo";

await loadDemoHouse({ clock: "live" }); // Populates store with demo entities
```

## Peer Dependencies

| Package | Required | Notes |
|---------|----------|-------|
| `@glasshome/ha-types` | Yes | TypeScript types for Home Assistant entities, services, and events |
| `solid-js` | Only for `./solid` subpath | SolidJS reactive primitives used by the hooks adapter |

## License

MIT
