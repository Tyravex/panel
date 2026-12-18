import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { systemOperationsApi } from "../api/systemOperations.api";
import { SYSTEM_OPERATIONS_HISTORY_KEY } from "./useOperationHistory";

export type SystemOperationAction = {
  type: "create" | "verify" | "download" | "testMail" | "verifyMail";
  id?: string;
};
export function useSystemOperationActions(sessionKey: string) {
  const client = useQueryClient();
  const inFlight = useRef(false);
  const [action, setAction] = useState<SystemOperationAction | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [queued, setQueued] = useState(false);
  const [connectionVerified, setConnectionVerified] = useState(false);
  const open = (next: SystemOperationAction) => {
    setPassword("");
    setError(false);
    setQueued(false);
    setConnectionVerified(false);
    setAction(next);
  };
  const close = () => {
    if (!inFlight.current) {
      setAction(null);
      setPassword("");
      setError(false);
    }
  };
  const execute = async () => {
    if (!action || inFlight.current || !password) return;
    inFlight.current = true;
    setBusy(true);
    setError(false);
    try {
      if (action.type === "create") await systemOperationsApi.create(password);
      else if (action.type === "testMail")
        await systemOperationsApi.testMail(password);
      else if (action.type === "verifyMail")
        await systemOperationsApi.verifyMail({
          confirmationPassword: password,
        });
      else if (action.type === "download" && action.id)
        await systemOperationsApi.download(action.id, password);
      else if (action.type === "verify" && action.id)
        await systemOperationsApi.verify(action.id, password);
      setQueued(action.type !== "download" && action.type !== "verifyMail");
      setConnectionVerified(action.type === "verifyMail");
      setAction(null);
      setPassword("");
      // Action results and readiness live under account/session-scoped caches. No task payloads are cached here.
      await Promise.all([
        client.invalidateQueries({
          queryKey: [SYSTEM_OPERATIONS_HISTORY_KEY, sessionKey],
        }),
        client.invalidateQueries({ queryKey: ["system-backups", sessionKey] }),
        client.invalidateQueries({ queryKey: ["system-mail", sessionKey] }),
      ]);
    } catch {
      setError(true);
      setPassword("");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return {
    action,
    password,
    setPassword,
    busy,
    error,
    queued,
    connectionVerified,
    open,
    close,
    execute,
  };
}
