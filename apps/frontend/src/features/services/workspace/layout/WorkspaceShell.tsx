import type { CSSProperties, ReactNode } from "react";
import type { WorkspaceProfile } from "../profiles/profile.types";
import type { WorkspacePreferences } from "../preferences/useWorkspacePreferences";

export function WorkspaceShell({
  profile,
  preferences,
  navigation,
  resources,
  children,
}: {
  profile: WorkspaceProfile;
  preferences: WorkspacePreferences;
  navigation: ReactNode;
  resources: ReactNode;
  children: ReactNode;
}) {
  const resourcesVisible = preferences.showResources && !!resources;
  const columns =
    preferences.navigation === "side"
      ? resourcesVisible
        ? "2xl:grid-cols-[190px_minmax(0,1fr)_280px] xl:grid-cols-[170px_minmax(0,1fr)_240px]"
        : "xl:grid-cols-[190px_minmax(0,1fr)]"
      : resourcesVisible
        ? "xl:grid-cols-[minmax(0,1fr)_280px]"
        : "";
  return (
    <div
      style={{ "--service-accent": profile.accent } as CSSProperties}
      data-service-profile={profile.id}
      data-service-variant={profile.variant}
      className="space-y-4"
    >
      {preferences.navigation === "top" && navigation}
      <div className={`grid items-start gap-4 ${columns}`}>
        {preferences.navigation === "side" && (
          <div className="min-w-0 xl:sticky xl:top-5">{navigation}</div>
        )}
        <main className="min-w-0 space-y-4">{children}</main>
        {resourcesVisible && (
          <div className="min-w-0 xl:sticky xl:top-5">{resources}</div>
        )}
      </div>
    </div>
  );
}
