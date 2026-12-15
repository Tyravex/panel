import { useEffect, useRef, useState } from "react";

export function useProfileMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const pointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node))
        setIsOpen(false);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    containerRef.current
      ?.querySelector<HTMLButtonElement>("[data-profile-link]")
      ?.focus();
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("keydown", keyboard);
    };
  }, [isOpen]);
  return { isOpen, setIsOpen, containerRef, triggerRef };
}
