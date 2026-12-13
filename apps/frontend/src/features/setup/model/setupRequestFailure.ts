import axios from "axios";

export type SetupRequestFailure =
  | { code: "tokenInvalid" | "error" }
  | { code: "rateLimited"; retryAfterSeconds: number };

function seconds(value: unknown): number | undefined {
  if (
    typeof value !== "number" &&
    (typeof value !== "string" || !/^\d+$/.test(value))
  )
    return;
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0)
    return Math.min(3600, Math.ceil(parsed));
}

export function setupRequestFailure(cause: unknown): SetupRequestFailure {
  if (!axios.isAxiosError(cause)) return { code: "error" };
  if (cause.response?.status === 401) return { code: "tokenInvalid" };
  if (cause.response?.status !== 429) return { code: "error" };
  const data: unknown = cause.response.data;
  const retryAfter =
    data && typeof data === "object" && "retryAfterSeconds" in data
      ? data.retryAfterSeconds
      : undefined;
  return {
    code: "rateLimited",
    retryAfterSeconds:
      seconds(retryAfter) ??
      seconds(cause.response.headers?.["retry-after"]) ??
      60,
  };
}
