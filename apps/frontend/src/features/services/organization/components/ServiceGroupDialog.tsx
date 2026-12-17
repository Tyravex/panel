import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SERVICE_GROUP_COLORS,
  SERVICE_ORGANIZATION_LIMITS,
  type PersonalServiceGroup,
  type ServiceGroupColor,
} from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { groupColors } from "../model/groupColors";

export function ServiceGroupDialog({
  group,
  names,
  onSave,
  onClose,
}: {
  group?: PersonalServiceGroup;
  names: string[];
  onSave(value: {
    id: string;
    name: string;
    color: ServiceGroupColor;
  }): Promise<boolean>;
  onClose(): void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(group?.name ?? "");
  const [color, setColor] = useState<ServiceGroupColor>(
    group?.color ?? "violet",
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const trimmed = name.trim().normalize("NFC");
  const invalid =
    !trimmed ||
    /\p{C}/u.test(trimmed) ||
    names.some(
      (value) =>
        value.normalize("NFC").toLocaleLowerCase("en") ===
        trimmed.toLocaleLowerCase("en"),
    );
  const submit = async () => {
    if (invalid || busy) return;
    setBusy(true);
    setFailed(false);
    const saved = await onSave({
      id: group?.id ?? crypto.randomUUID(),
      name: trimmed,
      color,
    });
    if (saved) onClose();
    else {
      setBusy(false);
      setFailed(true);
    }
  };
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title={t(`dashboard.organization.${group ? "editGroup" : "newGroup"}`)}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="block space-y-2 text-sm">
          <span>{t("dashboard.organization.groupName")}</span>
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={SERVICE_ORGANIZATION_LIMITS.name}
            disabled={busy}
            className="w-full rounded-xl border border-border-subtle bg-background px-3 py-2"
          />
        </label>
        <fieldset>
          <legend className="mb-2 text-sm">
            {t("dashboard.organization.color")}
          </legend>
          <div className="flex flex-wrap gap-2">
            {SERVICE_GROUP_COLORS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={color === value}
                aria-label={t(`dashboard.organization.colors.${value}`)}
                onClick={() => setColor(value)}
                disabled={busy}
                className="size-8 rounded-full border-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                style={{
                  backgroundColor: groupColors[value],
                  borderColor:
                    color === value
                      ? "var(--color-text-primary)"
                      : "transparent",
                }}
              />
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-text-secondary">
          {t("dashboard.organization.privateHelp")}
        </p>
        {failed && (
          <p role="alert" className="text-sm text-rose-300">
            {t("dashboard.organization.saveFailed")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-border-subtle px-3 py-2 text-sm"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={invalid || busy}
            className="rounded-xl bg-primary px-3 py-2 text-sm text-white disabled:opacity-40"
          >
            {t(busy ? "common.saving" : "common.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
