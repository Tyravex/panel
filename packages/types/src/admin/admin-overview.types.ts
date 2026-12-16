export interface OverviewData<TTimestamp = string> {
  measuredAt: string;
  services: { installStatus: string; _count: number }[] | null;
  users: number | null;
  nodes:
    | {
        id: string;
        name: string;
        status: string;
        lastSeenAt: TTimestamp | null;
        _count: { services: number };
      }[]
    | null;
  eggs: { isEnabled: boolean; _count: number }[] | null;
  plugins: { status: string; _count: number }[] | null;
  activeJobs: number | null;
}
