import { Gamepad2, Headphones, Cpu } from "lucide-react";
import { commonSections, type WorkspaceProfile } from "../profile.types";
export const gameProfiles: Record<
  "game" | "voice" | "other",
  WorkspaceProfile
> = {
  game: {
    id: "game",
    icon: Gamepad2,
    color: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    accent: "#fbbf24",
    sections: commonSections,
    upcoming: ["players", "extensions"],
  },
  voice: {
    id: "voice",
    icon: Headphones,
    color: "border-violet-400/30 bg-violet-400/10 text-violet-300",
    accent: "#a78bfa",
    sections: commonSections,
    upcoming: ["channels", "permissions"],
  },
  other: {
    id: "other",
    icon: Cpu,
    color: "border-primary/30 bg-primary/10 text-primary",
    accent: "#8b8dff",
    sections: commonSections,
    upcoming: [],
  },
};
