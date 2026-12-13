import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

const DialogDepth = createContext(0);
const stack: {
  token: symbol;
  depth: number;
  element: HTMLDivElement | null;
}[] = [];
let previousOverflow = "";

type Props = {
  open: boolean;
  onClose: () => void;
  busy?: boolean;
  role?: "dialog" | "alertdialog";
  labelledBy?: string;
  describedBy?: string;
  label?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
};

/** Owns portal, focus, scroll locking and dismissal for every dialog. */
export function DialogFrame({
  open,
  onClose,
  busy = false,
  role = "dialog",
  labelledBy,
  describedBy,
  label,
  initialFocusRef,
  className = "",
  children,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const depth = useContext(DialogDepth);
  const state = useRef({ onClose, busy, initialFocusRef });
  useEffect(() => {
    state.current = { onClose, busy, initialFocusRef };
  });
  useEffect(() => {
    if (!open) return;
    const token = Symbol("dialog");
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (!stack.length) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    stack.push({ token, depth, element: root.current });
    stack.sort((left, right) => left.depth - right.depth);
    const controls = () =>
      Array.from(
        root.current?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter(
        (element) => !element.closest('[hidden],[inert],[aria-hidden="true"]'),
      );
    if (stack[stack.length - 1]?.token === token)
      (
        state.current.initialFocusRef?.current ??
        controls()[0] ??
        root.current
      )?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (stack[stack.length - 1]?.token !== token) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!state.current.busy) state.current.onClose();
      }
      if (event.key !== "Tab") return;
      const items = controls();
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first) {
        event.preventDefault();
        root.current?.focus();
      } else if (
        event.shiftKey &&
        (active === first || !root.current?.contains(active))
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !root.current?.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keydown, true);
    return () => {
      document.removeEventListener("keydown", keydown, true);
      const wasTop = stack[stack.length - 1]?.token === token;
      stack.splice(
        stack.findIndex((entry) => entry.token === token),
        1,
      );
      if (!stack.length) document.body.style.overflow = previousOverflow;
      if (wasTop) {
        const remaining = stack[stack.length - 1]?.element;
        if (
          previous?.isConnected &&
          !previous.hasAttribute("disabled") &&
          (!remaining || remaining.contains(previous))
        )
          previous.focus();
        else
          (
            remaining?.querySelector<HTMLElement>(
              'button:not([disabled]),input:not([disabled]),[tabindex="0"]',
            ) ?? remaining
          )?.focus();
      }
    };
  }, [open, depth]);
  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      style={{ zIndex: 100 + depth }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={root}
        role={role}
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-busy={busy}
        tabIndex={-1}
        className={className}
      >
        <DialogDepth.Provider value={depth + 1}>
          {children}
        </DialogDepth.Provider>
      </div>
    </div>,
    document.body,
  );
}
