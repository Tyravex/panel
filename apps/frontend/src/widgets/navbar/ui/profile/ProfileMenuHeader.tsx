import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ProfileMenuHeader({
  username,
  email,
  roleLabel,
}: {
  username?: string;
  email?: string | null;
  roleLabel: string;
}) {
  return (
    <div className="mb-1 rounded-xl border border-border-subtle bg-surface p-3">
      <p className="truncate text-sm font-semibold">{username}</p>
      <p className="mt-1 truncate text-xs text-text-secondary">
        <PrivateValue kind="email" value={email} />
      </p>
      <span className="mt-2 inline-block rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary">
        {roleLabel}
      </span>
    </div>
  );
}
