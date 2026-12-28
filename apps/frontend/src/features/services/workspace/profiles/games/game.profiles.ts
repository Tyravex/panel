import { serviceProfileIcons } from "@/entities/service/presentation/profileIcons";
import { commonSections, type WorkspaceProfile } from "../profile.types";
export const gameProfiles: Record<
  "game" | "voice" | "other",
  WorkspaceProfile
> = {
  game: {
    id: "game",
    icon: serviceProfileIcons.game,
    color: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    accent: "#fbbf24",
    sections: commonSections,
    upcoming: ["players", "extensions"],
  },
  voice: {
    id: "voice",
    icon: serviceProfileIcons.voice,
    color: "border-violet-400/30 bg-violet-400/10 text-violet-300",
    accent: "#a78bfa",
    sections: commonSections,
    upcoming: ["channels", "permissions"],
  },
  other: {
    id: "other",
    icon: serviceProfileIcons.other,
    color: "border-primary/30 bg-primary/10 text-primary",
    accent: "#8b8dff",
    sections: commonSections,
    upcoming: [],
  },
};
