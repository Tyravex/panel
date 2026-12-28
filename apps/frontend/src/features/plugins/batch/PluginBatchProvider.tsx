import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { refreshNativePluginAccess } from "../native/refreshNativePluginAccess";
import { usePluginUpdated } from "../updates/usePluginUpdated";
import { PluginBatchContext } from "./PluginBatchContext";
import { PluginBatchDialog } from "./components/PluginBatchDialog";
import {
  PLUGIN_BATCH_LIMIT,
  targetFingerprint,
  type PluginBatchTarget,
} from "./model/types";

export function PluginBatchProvider(props: {
  targets: PluginBatchTarget[];
  children: ReactNode;
  onChanged?(): void;
}) {
  const session = useAuthStore(
    (state) => `${state.user?.id}:${state.sessionVersion}`,
  );
  return <PluginBatchSession key={session} {...props} />;
}
function PluginBatchSession({
  targets: input,
  children,
  onChanged,
}: {
  targets: PluginBatchTarget[];
  children: ReactNode;
  onChanged?(): void;
}) {
  const actor = useAuthStore((state) => state.user);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const canManage = ["plugin:read", "plugin:manage"].every((permission) =>
    actor?.permissions.includes(permission),
  );
  const client = useQueryClient();
  const [picked, setPicked] = useState<PluginBatchTarget[]>([]);
  const [dialog, setDialog] = useState<PluginBatchTarget[] | null>(null);
  const [busy, setBusy] = useState(false);
  const targets = input.filter(
    (target) => input.filter((other) => other.id === target.id).length === 1,
  );
  const selected = picked.filter((target) =>
    targets.some(
      (current) => targetFingerprint(current) === targetFingerprint(target),
    ),
  );
  const notify = usePluginUpdated(onChanged ?? (() => {}));
  const sameSession = () => {
    const current = useAuthStore.getState();
    return (
      current.user?.id === actor?.id &&
      current.sessionVersion === sessionVersion &&
      ["plugin:read", "plugin:manage"].every((permission) =>
        current.user?.permissions.includes(permission),
      )
    );
  };
  const toggle = (target: PluginBatchTarget) => {
    if (!canManage || busy) return;
    setPicked(
      selected.some((item) => item.id === target.id)
        ? selected.filter((item) => item.id !== target.id)
        : selected.length < PLUGIN_BATCH_LIMIT
          ? [...selected, target]
          : selected,
    );
  };
  const changed = async (rows: PluginBatchTarget[]) => {
    if (!sameSession()) return;
    await Promise.all(
      [
        "local-plugins",
        "installed-plugins",
        "plugin-catalog-updates",
        "themes",
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
    if (!sameSession()) return;
    const native = rows.find((row) => row.runtime === "native");
    if (native)
      await refreshNativePluginAccess(native.id).catch(() => undefined);
    if (sameSession()) notify();
  };
  return (
    <PluginBatchContext.Provider
      value={{
        targets,
        selected,
        canManage,
        busy,
        toggle,
        selectAll: () => {
          if (canManage && !busy)
            setPicked(targets.slice(0, PLUGIN_BATCH_LIMIT));
        },
        clear: () => {
          if (!busy) setPicked([]);
        },
        open: (action) => {
          const matching = selected.filter(
            (target) => target.action === action,
          );
          if (canManage && !busy && matching.length)
            setDialog(matching.map((item) => ({ ...item })));
        },
      }}
    >
      {children}
      {dialog && (
        <PluginBatchDialog
          targets={dialog}
          permitted={sameSession}
          onBusy={setBusy}
          onChanged={() => changed(dialog)}
          onClose={() => setDialog(null)}
        />
      )}
    </PluginBatchContext.Provider>
  );
}
