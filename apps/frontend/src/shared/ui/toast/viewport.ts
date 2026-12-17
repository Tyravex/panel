import { useEffect, useId, useRef, useState } from "react";
import { create } from "zustand";

interface Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
}
const useObstacles = create<{
  items: Record<string, Rect>;
  set(id: string, rect?: Rect): void;
}>((set) => ({
  items: {},
  set: (id, rect) =>
    set((state) => {
      if (JSON.stringify(state.items[id]) === JSON.stringify(rect))
        return state;
      const items = { ...state.items };
      if (rect) items[id] = rect;
      else delete items[id];
      return { items };
    }),
}));

/** Floating widgets publish geometry; the toast layer does not scan or observe the entire document. */
export function useToastObstacle(open: boolean) {
  const ref = useRef<HTMLElement>(null);
  const id = useId();
  useEffect(() => {
    const element = ref.current;
    if (!open || !element) return;
    const update = () => {
      const { top, left, right, bottom } = element.getBoundingClientRect();
      useObstacles.getState().set(id, { top, left, right, bottom });
    };
    update();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
      useObstacles.getState().set(id);
    };
  }, [open, id]);
  return ref;
}

function viewport() {
  const style = getComputedStyle(document.documentElement);
  const token = style.getPropertyValue("--panel-navbar-height").trim();
  const navbar =
    parseFloat(token) *
    (token.endsWith("rem") ? parseFloat(style.fontSize) || 16 : 1);
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    navbar: navbar || 64,
  };
}
export function toastPlacement(
  view: { width: number; height: number; navbar: number },
  obstacles: Rect[],
) {
  const width = Math.min(360, view.width - 32);
  const left = view.width - 16 - width;
  const bottom = Math.max(
    16,
    ...obstacles
      .filter(
        (rect) =>
          rect.right > left &&
          rect.left < view.width - 16 &&
          rect.bottom > 0 &&
          rect.top < view.height,
      )
      .map((rect) => view.height - rect.top + 12),
  );
  const available = Math.max(48, view.height - view.navbar - bottom - 16);
  const visible = Math.min(3, Math.max(1, Math.floor(available / 144)));
  return {
    bottom,
    visible,
    maxHeight: Math.min(
      180,
      Math.floor((available - (visible - 1) * 10) / visible),
    ),
  };
}
export function useToastPlacement() {
  const obstacles = useObstacles((state) => state.items);
  const [view, setView] = useState(viewport);
  useEffect(() => {
    const update = () => setView(viewport());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return toastPlacement(view, Object.values(obstacles));
}
