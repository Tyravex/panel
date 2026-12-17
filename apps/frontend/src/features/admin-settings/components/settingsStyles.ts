/** Keep administration cards aligned with account forms without shrinking touch targets. */
export const settingsStyles = {
  card: "min-w-0 rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5 lg:p-4",
  icon: "flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary",
  title: "text-base font-semibold",
} as const;
