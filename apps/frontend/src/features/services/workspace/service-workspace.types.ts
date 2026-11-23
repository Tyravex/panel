export { getServiceKind, type ServiceKind } from '../lib/serviceKind';

export interface WorkspaceService {
    id: string;
    name: string;
    category?: { key: string; name: string } | null;
    installStatus?: string | null;
    memoryMb?: number | null;
    cpuPercent?: number | null;
    diskMb?: number | null;
    egg?: { key: string; name?: string; version?: string } | null;}

export type ServiceSection =
    | "domains"
    | "overview"
    | "console"
    | "files"
    | "extensions"
    | "players"
    | "channels"
    | "permissions"
    | "environment"
    | "logs"
    | "modules"
    | "backups"
    | "schedules"
    | "settings";
