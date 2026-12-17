import { toast as transport } from "sonner";
import { ToastCard } from "./ToastCard";
import {
  toastDurations,
  toastIdentity,
  type ToastKind,
  type ToastOptions,
} from "./model";

function show(kind: ToastKind, message: string, options: ToastOptions = {}) {
  const id = toastIdentity(kind, message, options);
  const duration = options.duration ?? toastDurations[kind];
  // One stable transport ID updates loading -> success/error and collapses duplicates.
  // Card timers handle hover/focus/visibility; the transport must not run a second timer.
  return transport.custom(
    () => (
      <ToastCard
        id={id}
        kind={kind}
        message={message}
        options={options}
        duration={duration}
      />
    ),
    {
      id,
      duration: Infinity,
      closeButton: false,
    },
  );
}
export const toast = {
  success: (message: string, options?: ToastOptions) =>
    show("success", message, options),
  info: (message: string, options?: ToastOptions) =>
    show("info", message, options),
  warning: (message: string, options?: ToastOptions) =>
    show("warning", message, options),
  error: (message: string, options?: ToastOptions) =>
    show("error", message, options),
  loading: (message: string, options?: ToastOptions) =>
    show("loading", message, options),
  dismiss: transport.dismiss,
};
