import type { ReactNode } from "react";
export const securityInput =
  "w-full rounded-xl border border-border-subtle bg-background p-3 text-sm";
export const securityButton =
  "rounded-xl border border-border-subtle bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary disabled:opacity-40";
export function SecurityCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
