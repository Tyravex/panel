import { useTranslation } from "react-i18next";
import {
  SERVICE_PERMISSIONS,
  withServicePermissionDependencies,
  withoutServicePermission,
  type ServicePermission,
} from "@shared/types";

export function ServicePermissionSelector({
  allowed,
  selected,
  onChange,
}: {
  allowed: readonly ServicePermission[];
  selected: ServicePermission[];
  onChange: (permissions: ServicePermission[]) => void;
}) {
  const { t } = useTranslation();
  const groups = new Map<string, ServicePermission[]>();
  for (const permission of SERVICE_PERMISSIONS) {
    if (!allowed.includes(permission)) continue;
    const group =
      permission === "service:view" ? "overview" : permission.split(":")[1];
    groups.set(group, [...(groups.get(group) ?? []), permission]);
  }
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      {[...groups].map(([group, permissions]) => (
        <fieldset
          key={group}
          className="space-y-2 rounded-xl border border-border-subtle p-3"
        >
          <legend className="px-1 text-sm font-semibold text-primary">
            {t(`serviceMembers.groups.${group}`)}
          </legend>
          {permissions.map((permission) => (
            <label
              key={permission}
              className="flex items-start gap-2 rounded-lg bg-background p-2 text-sm"
            >
              <input
                type="checkbox"
                disabled={
                  permission === "service:view" ||
                  !withServicePermissionDependencies([permission]).every(
                    (value) => allowed.includes(value),
                  )
                }
                checked={selected.includes(permission)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? withServicePermissionDependencies([
                          ...selected,
                          permission,
                        ])
                      : withoutServicePermission(selected, permission),
                  )
                }
              />
              <span>
                {t(
                  `serviceMembers.permissions.${permission.replace(/:/g, "_")}`,
                )}
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}
