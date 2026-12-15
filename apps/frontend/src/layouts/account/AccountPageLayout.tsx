import type { ReactNode } from "react";

export function AccountPageLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 text-sm sm:p-6 lg:space-y-5 lg:px-8">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-3xl text-sm leading-6 text-text-secondary">
          {description}
        </p>
      </header>
      {children}
    </div>
  );
}
