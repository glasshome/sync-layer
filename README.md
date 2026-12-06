# @glasshome/sync-layer

Reactive Home Assistant state for [GlassHome](https://glasshome.app) widgets and the dashboard that hosts them. It holds the entity store, the history, forecast and calendar reads, and the SolidJS hooks over them, typed with `@glasshome/ha-types`.

## Install

```bash
bun add @glasshome/sync-layer @glasshome/ha-types solid-js
```

`@glasshome/ha-types` and `solid-js` are required peers.

## Entries

Each entry is listed with its audience.

| Entry | Audience | Semver |
|---|---|---|
| `@glasshome/sync-layer` | widget-reachable | promised |
| `@glasshome/sync-layer/solid` | widget-reachable | promised |
| `@glasshome/sync-layer/host` | host | none |
| `@glasshome/sync-layer/guest` | guest | none |
| `@glasshome/sync-layer/worker` | host | none |
| `@glasshome/sync-layer/demo` | host | none |

### `@glasshome/sync-layer`

Audience: widget-reachable. Entity, area and device types (`EntityView`, `AreaView`, `DeviceView`, `WatchError`), the read-only `state` store, `getEntityView`, `hassMediaUrl`, history reads (`trackEntityHistory`, `untrackEntityHistory`, `historyStateToTimeline`), `fetchForecast` and `getForecasts`. It has no write path and no service calls.

### `@glasshome/sync-layer/solid`

Audience: widget-reachable. SolidJS hooks: `useEntity`, `useEntities`, `useArea`, `useAreas`, `useConnection`, `useHistory`, `useEntityHistory`, `useEntityStatistics`, `useForecast`, `useCalendarEvents`, `useCamera`, `useService`, `useToggle`, `useTurnOn`, `useTurnOff`, `useHassConfig`, `useUnitSystem`, `useCurrency` and `useStore`. `useEntities` takes ids or a query, `{ kind, area }`, and a `switch` query lists the helper switches too.

```typescript
import { useEntity, useConnection } from "@glasshome/sync-layer/solid";

const light = useEntity("light.living_room");
const connection = useConnection();
```

### `@glasshome/sync-layer/host`

Audience: host. Connection lifecycle for the app that owns the Home Assistant connection: `createHaBridge`, `attachBridgeToStore`, `detachBridgeFromStore`, `applyBridgeConnState`, `reloadAfterBridgeReconnect`, `disconnect`, `registerEntity`, `installDataSource`, `homeAssistantSource`, `callService` and the camera calls.

This entry makes no semver promise. Dash, the realm and the SDK pin sync-layer to an exact version.

### `@glasshome/sync-layer/guest`

Audience: guest. The seams the widget realm wires into the sandboxed guest: `installDataSource`, `setState`, `setPrivilegedConn`, `callService`, the camera calls and `historyStateToTimeline`.

This entry makes no semver promise. Dash, the realm and the SDK pin sync-layer to an exact version.

### `@glasshome/sync-layer/worker`

Audience: host. The worker that holds the Home Assistant socket and enforces each widget's service-call grants. The host starts it through `createHaBridge`; nothing imports it directly.

This entry makes no semver promise. Dash, the realm and the SDK pin sync-layer to an exact version.

### `@glasshome/sync-layer/demo`

Audience: host. A data source that fills the store with a fixture house: `loadDemoHouse`, `unloadDemoData`, `resetDemo`, `isDemoMode` and `DEMO_ENTITY_IDS`. The host installs it through `installDataSource`.

```typescript
import { loadDemoHouse } from "@glasshome/sync-layer/demo";

await loadDemoHouse({ clock: "live" });
```

This entry makes no semver promise. Dash, the realm and the SDK pin sync-layer to an exact version.

## Not promised

Any 1.x release may change these on the promised entries:

- History point caps (`MAX_HISTORY_POINTS`).
- Bucketing of live history points.
- Array identity per append: a history array may be replaced or mutated in place.
- Whether `hassMediaUrl` passes an absolute URL through or proxies it.

## License

MIT
