import type { MinecraftConfigurationView } from "@shared/types";

type Snapshot = MinecraftConfigurationView;
export interface MinecraftConfigurationDraftState {
  edit: { base: Snapshot; values: Record<string, string> } | null;
  acknowledged?: {
    snapshot: Snapshot;
    previousRevision: string;
    readAt: number;
  };
}

export function deriveMinecraftConfigurationDraft(
  state: MinecraftConfigurationDraftState,
  snapshot: Snapshot,
  readAt: number,
) {
  const confirmed = state.acknowledged;
  // Keep a confirmed save visible only while the query still holds its old read.
  const current =
    confirmed &&
    snapshot.revision === confirmed.previousRevision &&
    readAt <= confirmed.readAt
      ? confirmed.snapshot
      : snapshot;
  const base = state.edit?.base ?? current;
  const values = state.edit?.values ?? current.values;
  return {
    base,
    values,
    dirty: state.edit !== null,
    conflict: state.edit !== null && snapshot.revision !== base.revision,
  };
}

export function changeMinecraftConfigurationDraft(
  state: MinecraftConfigurationDraftState,
  snapshot: Snapshot,
  readAt: number,
  key: string,
  value: string,
): MinecraftConfigurationDraftState {
  const current = deriveMinecraftConfigurationDraft(state, snapshot, readAt);
  const values = { ...current.values, [key]: value };
  const changed = Object.keys(values).some(
    (name) => values[name] !== current.base.values[name],
  );
  return { ...state, edit: changed ? { base: current.base, values } : null };
}
