import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type ReactElement,
  cloneElement,
} from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";
export function InfoTip({
  label,
  children,
  trigger,
  placement = "bottom",
  className,
}: {
  label: string;
  children: ReactNode;
  trigger?: ReactElement<{ "aria-describedby"?: string }>;
  placement?: "top" | "bottom";
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState({ left: 12, top: 0, width: 256 });
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = root.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(288, window.innerWidth - 24);
      const height = tooltip.current?.getBoundingClientRect().height ?? 160;
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: Math.max(
          12,
          Math.min(
            placement === "top" ? rect.top - height - 8 : rect.bottom + 8,
            window.innerHeight - height - 12,
          ),
        ),
        width,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, placement]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  return (
    <span
      ref={root}
      className={className ?? "relative inline-flex align-middle"}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          event.stopPropagation();
        }
      }}
    >
      {trigger ? (
        cloneElement(trigger, { "aria-describedby": open ? id : undefined })
      ) : (
        <button
          type="button"
          aria-label={label}
          aria-expanded={open}
          aria-describedby={open ? id : undefined}
          onClick={() => setOpen(true)}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          onBlur={() => setOpen(false)}
          className="rounded-full p-1 text-text-secondary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Info size={15} aria-hidden="true" />
        </button>
      )}
      {open &&
        createPortal(
          <span
            id={id}
            ref={tooltip}
            role="tooltip"
            style={position}
            className="pointer-events-none fixed z-[80] rounded-xl border border-border-subtle bg-background p-3 text-left text-xs font-normal leading-5 text-text-primary shadow-xl"
          >
            {children}
          </span>,
          document.body,
        )}
    </span>
  );
}
