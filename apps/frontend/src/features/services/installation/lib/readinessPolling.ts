import { isAxiosError } from "axios";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";

export function readinessPollInterval(
  data: { startBlockers?: readonly string[] } | undefined,
  error: unknown,
): number | false {
  if (
    isAxiosError(error) &&
    [401, 403, 404].includes(error.response?.status ?? 0)
  )
    return false;
  const busy =
    data?.startBlockers?.includes("AGENT_WORKSPACE_UNAVAILABLE") ||
    (error &&
      ["WORKSPACE_BUSY", "WORKSPACE_TIMEOUT"].includes(
        getApiErrorMessage(error),
      ));
  if (busy && !data?.startBlockers?.includes("NODE_OFFLINE")) return 5000;
  return error ? 60000 : 30000;
}
