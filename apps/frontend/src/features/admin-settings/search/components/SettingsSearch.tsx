import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { searchSettings } from "../model/settingsCatalog";
export function SettingsSearch({
  permissions,
}: {
  permissions: readonly string[];
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const entries = searchSettings(value, permissions, (key) => t(key));
  return (
    <section className="space-y-2">
      <label className="relative block">
        <span className="sr-only">{t("adminSettings.workspace.search")}</span>
        <Search
          size={16}
          aria-hidden="true"
          className="absolute left-3 top-2.5 text-text-secondary"
        />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          type="search"
          placeholder={t("adminSettings.workspace.search")}
          className="min-h-9 w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 pl-9 text-sm"
        />
      </label>
      {value.trim() && (
        <div
          className="rounded-xl border border-border-subtle bg-surface p-2"
          aria-live="polite"
        >
          {entries.length ? (
            <ul className="grid gap-1 md:grid-cols-2">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Link
                    to={entry.path}
                    onClick={() => setValue("")}
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-primary/10"
                  >
                    <span className="font-medium">{t(entry.labelKey)}</span>{" "}
                    <span className="ml-2 text-xs text-text-secondary">
                      {t(entry.sectionKey)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-2 text-sm text-text-secondary">
              {t("adminSettings.workspace.noSearchResults")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
