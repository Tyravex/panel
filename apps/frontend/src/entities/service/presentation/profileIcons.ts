import {
  Blocks,
  Bot,
  Cpu,
  Gamepad2,
  Headphones,
  Network,
  Send,
  type LucideIcon,
} from "lucide-react";
import type { ServiceProfileId } from "../model/profileIdentity";

export const serviceProfileIcons: Record<ServiceProfileId, LucideIcon> = {
  discord: Bot,
  telegram: Send,
  bot: Bot,
  minecraft: Blocks,
  "minecraft-proxy": Network,
  game: Gamepad2,
  voice: Headphones,
  other: Cpu,
};
