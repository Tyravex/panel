import type { ReactNode } from "react";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { FooterContent } from "@/shared/ui/footer";
import "./setup-layout.css";

export function SetupLayout({
  title,
  description,
  languageSwitcher,
  children,
  embedded = false,
}: {
  title?: string;
  description?: string;
  languageSwitcher?: ReactNode;
  children: ReactNode;
  embedded?: boolean;
}) {
  const Root = embedded ? "section" : "main";
  return (
    <Root
      className={`tyravex-setup ${embedded ? "setup-embedded" : "setup-shell"}`}
    >
      {!embedded && (
        <header className="setup-topbar">
          <div className="setup-brand">
            <BrandMark decorative />
            <span>Tyravex</span>
          </div>
          {languageSwitcher}
        </header>
      )}
      <div className="setup-container">
        {title && (
          <div className="setup-heading">
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
        )}
        <div className="setup-body">{children}</div>
        {!embedded && (
          <footer className="setup-footer">
            <FooterContent includeLinks={false} />
          </footer>
        )}
      </div>
    </Root>
  );
}
