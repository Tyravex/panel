import { Archive, CalendarClock, Folder, Globe, Layers, Mic2, Puzzle, Settings2, Shield, Users, Variable, type LucideIcon } from 'lucide-react';
import type { ServiceSection } from './service-workspace.types';

export const serviceSectionIcons: Partial<Record<ServiceSection, LucideIcon>> = {
  domains: Globe,
  overview: Layers, files: Folder, environment: Variable, settings: Settings2,
  modules: Puzzle, players: Users, extensions: Puzzle, backups: Archive,
  schedules: CalendarClock, channels: Mic2, permissions: Shield,
};
