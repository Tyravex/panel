import { Bot, Send } from "lucide-react";
import { commonSections, type WorkspaceProfile } from "../profile.types";
export const botProfiles: Record<
  "discord" | "telegram" | "bot",
  WorkspaceProfile
> = {
  discord: {
    id: "discord",
    icon: Bot,
    color: "border-indigo-400/30 bg-indigo-400/10 text-indigo-300",
    accent: "#818cf8",
    sections: commonSections,
    upcoming: [],
  },
  telegram: {
    id: "telegram",
    icon: Send,
    color: "border-sky-400/30 bg-sky-400/10 text-sky-300",
    accent: "#38bdf8",
    sections: commonSections,
    upcoming: [],
  },
  bot: {
    id: "bot",
    icon: Bot,
    color: "border-violet-400/30 bg-violet-400/10 text-violet-300",
    accent: "#a78bfa",
    sections: commonSections,
    upcoming: [],
  },
};
