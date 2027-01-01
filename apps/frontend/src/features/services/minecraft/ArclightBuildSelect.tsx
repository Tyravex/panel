import { ARCLIGHT_PROFILE_OPTIONS } from "@shared/types";

/** Values are the same reviewed build IDs resolved by the backend, never free-form loader commands. */
export function ArclightBuildSelect({
  value,
  onChange,
  className,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  className: string;
  disabled?: boolean;
}) {
  return (
    <select
      className={className}
      value={value || ARCLIGHT_PROFILE_OPTIONS[0].engineVersion}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {ARCLIGHT_PROFILE_OPTIONS.map((profile) => (
        <option key={profile.id} value={profile.engineVersion}>
          {profile.name} · {profile.loaderVersion}
        </option>
      ))}
    </select>
  );
}
