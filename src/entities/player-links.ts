import { deepEqual } from "../core/equal";
import { createShared } from "../core/shared";
import { state } from "../core/store";
import type { EntityId } from "../core/types";
import { canLink } from "../home-assistant/abilities";
import { featuresOf } from "../home-assistant/fields";
import { byDomain } from "../solid/indices";

const linkableOn = createShared<string, readonly string[]>(
  (platform) =>
    (byDomain().media_player ?? [])
      .filter((id) => {
        const registry = state.entityRegistry[id];
        return (
          registry?.platform === platform && canLink(featuresOf(state.entities[id], registry) ?? 0)
        );
      })
      .sort(),
  { equals: deepEqual },
);

/** The players one can play together with, itself included: those of its own integration. */
export function linkablePlayers(id: EntityId): readonly string[] | undefined {
  const platform = state.entityRegistry[id]?.platform;
  return platform === undefined ? undefined : linkableOn(platform);
}
