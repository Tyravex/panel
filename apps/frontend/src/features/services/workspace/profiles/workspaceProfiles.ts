import { Bot, Gamepad2, Headphones, Cpu, type LucideIcon } from 'lucide-react';
import { getServiceKind } from '../../lib/serviceKind';
import type { ServiceSection } from '../service-workspace.types';

export type WorkspaceProfileId = 'discord' | 'telegram' | 'bot' | 'minecraft' | 'game' | 'voice' | 'other';
export interface WorkspaceProfile { id: WorkspaceProfileId; icon: LucideIcon; color: string; sections: ServiceSection[]; upcoming: ServiceSection[] }
const common: ServiceSection[] = ['overview', 'files', 'environment', 'backups', 'schedules', 'domains', 'settings'];
const bots = { icon: Bot, color: 'border-sky-400/25 bg-sky-400/10 text-sky-300', sections: common, upcoming: ['modules'] as ServiceSection[] };
const games = { icon: Gamepad2, color: 'border-amber-400/25 bg-amber-400/10 text-amber-300', sections: common, upcoming: ['players', 'extensions'] as ServiceSection[] };

export const workspaceProfiles: Record<WorkspaceProfileId, WorkspaceProfile> = {
  discord: { id: 'discord', ...bots },
  telegram: { id: 'telegram', ...bots },
  bot: { id: 'bot', ...bots },
  minecraft: { id: 'minecraft', ...games },
  game: { id: 'game', ...games },
  voice: { id: 'voice', icon: Headphones, color: 'border-violet-400/25 bg-violet-400/10 text-violet-300', sections: common, upcoming: ['channels', 'permissions'] },
  other: { id: 'other', icon: Cpu, color: 'border-primary/25 bg-primary/10 text-primary', sections: common, upcoming: [] },
};

export function resolveWorkspaceProfile(categoryKey?: string | null, eggKey?: string | null): WorkspaceProfile {
  const category = categoryKey?.trim().toLowerCase();
  if (category === 'discord_bot') return workspaceProfiles.discord;
  if (category === 'telegram_bot') return workspaceProfiles.telegram;
  if (category === 'minecraft' || category === 'minecraft_server' || getServiceKind(category) === 'game' && /^tyravex\.minecraft(?:\.|$)/.test(eggKey ?? '')) return workspaceProfiles.minecraft;
  return workspaceProfiles[getServiceKind(category)];
}
