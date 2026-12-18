import { useTranslation } from "react-i18next";
import type {
  AlertRecipientDirectory,
  AlertRecipientSelector,
  AlertRecipientGroup,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
export function AlertRecipientEditor({
  value,
  onChange,
  directory,
  groups = [],
  disabled = false,
}: {
  value: AlertRecipientSelector;
  onChange: (value: AlertRecipientSelector) => void;
  directory: AlertRecipientDirectory | undefined;
  groups?: AlertRecipientGroup[];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const toggle = <T extends string | number>(list: T[], id: T) =>
    list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  // A bounded directory must never erase selections outside its current page.
  const retainUnlisted = <T extends string | number>(
    current: T[],
    listed: T[],
    selected: T[],
  ) => [...current.filter((item) => !listed.includes(item)), ...selected];
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-xl border border-border-subtle bg-background/25 p-3"
    >
      <legend className="px-1 text-xs font-medium">{tr("recipients")}</legend>
      {!directory && (
        <p className="text-xs text-text-secondary">{t("common.loading")}</p>
      )}
      {directory && (
        <>
          {!directory.canReadRoles && (
            <p className="text-xs text-status-warning">
              {tr("roleAccessRequired")}
            </p>
          )}
          {!!directory.roles.length && (
            <div className="max-h-44 overflow-y-auto grid gap-2 sm:grid-cols-2">
              {directory.roles.map((role) => (
                <label
                  key={role.id}
                  className="flex items-center gap-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={value.roleIds.includes(role.id)}
                    onChange={() =>
                      onChange({
                        ...value,
                        roleIds: toggle(value.roleIds, role.id),
                      })
                    }
                    className="accent-primary"
                  />
                  {role.name}
                  <span className="text-text-secondary">
                    {role._count.users}
                  </span>
                </label>
              ))}
            </div>
          )}
          <label className="block space-y-1 text-xs">
            <span>{tr("permissionCriteria")}</span>
            <select
              multiple
              className={`${formStyles.input} min-h-24`}
              value={value.permissions}
              onChange={(event) =>
                onChange({
                  ...value,
                  permissions: retainUnlisted(
                    value.permissions,
                    directory.permissions,
                    Array.from(event.target.selectedOptions).map(
                      (option) => option.value,
                    ),
                  ),
                })
              }
            >
              {directory.permissions.map((permission) => (
                <option key={permission}>{permission}</option>
              ))}
            </select>
          </label>
          {directory.canReadUsers ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span>{tr("individuals")}</span>
                <select
                  multiple
                  className={`${formStyles.input} min-h-24`}
                  value={value.userIds.map(String)}
                  onChange={(event) =>
                    onChange({
                      ...value,
                      userIds: retainUnlisted(
                        value.userIds,
                        directory.users.map((user) => user.id),
                        Array.from(event.target.selectedOptions).map((option) =>
                          Number(option.value),
                        ),
                      ),
                    })
                  }
                >
                  {directory.users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.username} · {user.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span>{tr("exclusions")}</span>
                <select
                  multiple
                  className={`${formStyles.input} min-h-24`}
                  value={value.excludedUserIds.map(String)}
                  onChange={(event) =>
                    onChange({
                      ...value,
                      excludedUserIds: retainUnlisted(
                        value.excludedUserIds,
                        directory.users.map((user) => user.id),
                        Array.from(event.target.selectedOptions).map((option) =>
                          Number(option.value),
                        ),
                      ),
                    })
                  }
                >
                  {directory.users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.username} · {user.id}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <p className="text-xs text-status-warning">
              {tr("userAccessRequired")}
            </p>
          )}
          {!!groups.length && (
            <div className="flex flex-wrap gap-3">
              {groups.map((group) => (
                <label
                  className="flex items-center gap-2 text-xs"
                  key={group.id}
                >
                  <input
                    type="checkbox"
                    checked={value.groupIds.includes(group.id)}
                    onChange={() =>
                      onChange({
                        ...value,
                        groupIds: toggle(value.groupIds, group.id),
                      })
                    }
                    className="accent-primary"
                  />
                  {group.name}
                  {!group.enabled && ` · ${tr("disabled")}`}
                </label>
              ))}
            </div>
          )}
          <p className="text-[11px] leading-5 text-text-secondary">
            {tr("recipientHelp", {
              users: directory.userLimit,
              roles: directory.roleLimit,
            })}
          </p>
        </>
      )}
    </fieldset>
  );
}
