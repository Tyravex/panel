const itemBase =
  "flex min-h-11 items-center gap-3 text-sm transition-colors lg:min-h-9 lg:gap-2.5 lg:text-[13px]";

/** Shared shell navigation stays comfortable on touch screens and compact on desktop. */
export const navigationStyles = {
  item: `${itemBase} rounded-xl px-3 py-2.5 lg:py-2`,
  nestedItem: `${itemBase} rounded-lg px-3 py-2.5 lg:py-2`,
  favoriteItem: `${itemBase} rounded-xl px-3 py-2.5 lg:py-1.5`,
  sectionTrigger:
    "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-text-secondary hover:bg-white/5 hover:text-text-primary lg:min-h-8 lg:py-1.5 lg:text-[11px]",
  icon: "size-[18px] shrink-0 lg:size-4",
};
