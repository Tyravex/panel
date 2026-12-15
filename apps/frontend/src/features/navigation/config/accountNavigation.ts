import {
  Activity,
  Bell,
  Clock3,
  KeyRound,
  Monitor,
  Palette,
  Terminal,
  UserRound,
} from "lucide-react";

/** Shared destinations for account sidebar links and the navbar account menu. */
export const accountNavigation = [
  {
    path: "/profile",
    label: "My account",
    labelKey: "profile.workspace.account",
    icon: UserRound,
    end: true,
  },
  {
    path: "/profile/sessions",
    label: "Sessions",
    labelKey: "profile.workspace.sessions",
    icon: Monitor,
  },
  {
    path: "/settings/preferences",
    label: "Preferences",
    labelKey: "profile.workspace.preferences",
    icon: Clock3,
  },
  {
    path: "/settings/notifications",
    label: "Notifications",
    labelKey: "profile.workspace.notifications",
    icon: Bell,
  },
  {
    path: "/settings/appearance",
    label: "Appearance",
    labelKey: "profile.workspace.appearance",
    icon: Palette,
  },
  {
    path: "/profile/activity",
    label: "Account activity",
    labelKey: "profile.workspace.activity",
    icon: Activity,
  },
  {
    path: "/profile/api-keys",
    label: "API keys",
    labelKey: "profile.workspace.apiKeys",
    icon: KeyRound,
  },
  {
    path: "/profile/ssh-keys",
    label: "SSH keys",
    labelKey: "profile.workspace.sshKeys",
    icon: Terminal,
  },
] as const;
