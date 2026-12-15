export const formStyles = {
  section:
    "min-w-0 space-y-4 rounded-2xl border border-border-subtle/70 bg-surface p-4 sm:p-5",
  input:
    "min-h-10 w-full min-w-0 rounded-xl border border-border-subtle bg-background/70 px-3 py-2 text-sm text-text-primary outline-none transition focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-50 lg:min-h-9 lg:py-1.5",
  primary:
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 lg:min-h-9 lg:px-3 lg:py-1.5",
  secondary:
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border-subtle px-4 py-2 text-sm font-medium text-text-secondary transition hover:bg-primary/10 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 lg:min-h-9 lg:px-3 lg:py-1.5",
  actions: "flex flex-wrap items-center justify-end gap-2 pt-2",
} as const;
