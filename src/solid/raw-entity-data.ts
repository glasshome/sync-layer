import type { Accessor } from "solid-js";
import { createMemo } from "solid-js";
import type { RawEntityView } from "../core/types";
import { getEntityView, rawEntityView } from "../entities/views";
import { useAreas, useEntities } from "./hooks";
import { byDomain } from "./indices";

/** One entity's raw view, read where it is called; a host reader that needs Home Assistant's own fields reads this. */
export function getRawEntityView(id: string): RawEntityView | undefined {
  const view = getEntityView(id);
  return view && rawEntityView(view);
}

/** Raw views of a reactive id list, registered for live updates while mounted. */
function useRawEntities(ids: Accessor<string[]>): Accessor<RawEntityView[]> {
  const registered = useEntities(ids);
  return createMemo(() => {
    registered();
    return ids().flatMap((id) => getRawEntityView(id) ?? []);
  });
}

/** The entity data a host's pickers read: raw views, since they show registry fields. */
export const rawEntityData = Object.freeze({
  entityIdsByDomain: byDomain,
  useEntities: useRawEntities,
  getEntityView: getRawEntityView,
  useAreas,
});
