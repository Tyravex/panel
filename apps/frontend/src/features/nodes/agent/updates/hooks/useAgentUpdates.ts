import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import type { AgentUpdatePlan } from "@shared/types";
import { agentUpdatesApi } from "../api/agentUpdatesApi";

export function useAgentUpdates(nodeId: string) {
  const user = useAuthStore((s) => s.user);
  const sessionVersion = useAuthStore((s) => s.sessionVersion);
  const canManage = !!user?.permissions.includes("node:manage");
  const canInstall = canManage && !!user?.permissions.includes("system:manage");
  const scope = [nodeId, user?.id, sessionVersion, canManage, canInstall];
  const [plan, setPlan] = useScopedState<AgentUpdatePlan | null>(scope, null);
  const [password, setPassword] = useScopedState(scope, "");
  const [busy, setBusy] = useScopedState(scope, false);
  const [error, setError] = useScopedState(scope, "");
  const query = useQuery({
    queryKey: ["node-agent-updates", ...scope],
    queryFn: ({ signal }) => agentUpdatesApi.get(nodeId, signal),
    gcTime: 0,
    retry: false,
    refetchInterval: 10000,
  });
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      const auth = useAuthStore.getState();
      if (auth.user?.id === user?.id && auth.sessionVersion === sessionVersion)
        await query.refetch();
    } catch (e) {
      const code = (e as { response?: { data?: { message?: unknown } } })
        .response?.data?.message;
      setError(
        typeof code === "string" && /^[A-Z_]+$/.test(code)
          ? code
          : "REQUEST_FAILED",
      );
    } finally {
      setBusy(false);
    }
  };
  return {
    query,
    canManage,
    canInstall,
    plan,
    password,
    setPassword,
    busy,
    error,
    closePlan: () => {
      if (!busy) {
        setPlan(null);
        setPassword("");
      }
    },
    check: () => run(() => agentUpdatesApi.check(nodeId)),
    configure: (settings: Parameters<typeof agentUpdatesApi.settings>[1]) =>
      run(() => agentUpdatesApi.settings(nodeId, settings)),
    prepare: () =>
      run(async () => {
        setPlan(await agentUpdatesApi.plan(nodeId));
      }),
    install: () =>
      run(async () => {
        if (!plan) return;
        await agentUpdatesApi.install(nodeId, plan.token, password);
        setPlan(null);
        setPassword("");
      }),
  };
}
