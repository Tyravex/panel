export type ToastKind = "success" | "info" | "warning" | "error" | "loading";
export interface ToastContext {
  id: string;
  name?: string;
}
export interface ToastOptions {
  id?: string | number;
  description?: string;
  context?: ToastContext;
  duration?: number;
  action?: { label: string; onClick(): void };
}
export const toastDurations: Record<ToastKind, number> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 8000,
  loading: Infinity,
};

/** Deduplicate by content without placing message text or sensitive values in DOM identifiers. */
export function toastIdentity(
  kind: ToastKind,
  message: string,
  options: ToastOptions,
) {
  if (options.id !== undefined) return options.id;
  const content = JSON.stringify([
    kind,
    message,
    options.description,
    options.context,
  ]);
  let hash = 2166136261;
  for (let index = 0; index < content.length; index++)
    hash = Math.imul(hash ^ content.charCodeAt(index), 16777619);
  return `panel-toast-${(hash >>> 0).toString(16)}`;
}
