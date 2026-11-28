import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  DomainAdministrationView,
  DomainZone,
  DomainZoneInput,
} from "@shared/types";
import { Modal } from "@/shared/ui/Modal";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

function EggRuleForm({
  zone,
  eggs,
  busy,
  onSave,
}: {
  zone: DomainZone;
  eggs: NonNullable<DomainAdministrationView["eggs"]>;
  busy: boolean;
  onSave: (zone: DomainZoneInput, id: string) => void;
}) {
  const { t } = useTranslation();
  const [restricted, setRestricted] = useState(!!zone.allowedEggKeys?.length),
    [selected, setSelected] = useState(zone.allowedEggKeys ?? []),
    [search, setSearch] = useState("");
  const options = [
    ...eggs,
    ...selected
      .filter((key) => !eggs.some((egg) => egg.key === key))
      .map((key) => ({ key, name: key, category: "other" })),
  ].filter((egg) =>
    `${egg.name} ${egg.key}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(
          {
            hostname: zone.hostname,
            provider: zone.provider,
            providerZoneId: zone.providerZoneId,
            enabled: zone.enabled,
            userSelectable: zone.userSelectable,
            automatic: zone.automatic,
            allowedEggKeys: restricted ? selected : [],
          },
          zone.id,
        );
      }}
    >
      <p className="text-sm text-text-secondary">{t("domains.ui.rulesHelp")}</p>
      <fieldset disabled={busy} className="space-y-4">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={!restricted}
            onChange={(event) => setRestricted(!event.target.checked)}
          />
          {t("domains.ui.allEggs")}
        </label>
        {restricted && (
          <>
            <input
              aria-label={t("domains.ui.searchEggs")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-surface p-3 text-sm"
              placeholder={t("domains.ui.searchEggs")}
            />
            <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-border-subtle p-3">
              {options.map((egg) => (
                <label
                  key={egg.key}
                  className="flex items-start gap-3 rounded-lg p-2 hover:bg-primary/5"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(egg.key)}
                    onChange={(event) =>
                      setSelected((previous) =>
                        event.target.checked
                          ? [...previous, egg.key]
                          : previous.filter((key) => key !== egg.key),
                      )
                    }
                    className="mt-1"
                  />
                  <span className="text-sm">
                    {egg.name}
                    <code className="mt-1 block text-xs text-text-secondary">
                      {egg.key}
                    </code>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        <button
          disabled={restricted && !selected.length}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {t("domains.save")}
        </button>
      </fieldset>
    </form>
  );
}

export function DomainEggRulesPanel({
  data,
  busy,
  canEdit,
  onSave,
}: {
  data: DomainAdministrationView;
  busy: boolean;
  canEdit: boolean;
  onSave: (input: DomainZoneInput, id: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<DomainZone | null>(null);
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t("domains.ui.eggRules")}</h2>
      <p className="text-sm text-text-secondary">{t("domains.ui.rulesHelp")}</p>
      {data.zones.map((zone) => (
        <article
          key={zone.id}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-5"
        >
          <div>
            <h3 className="font-medium">
              <PrivateValue value={zone.hostname} />
            </h3>
            <p className="mt-2 text-sm text-text-secondary">
              {zone.allowedEggKeys?.length
                ? t("domains.ui.allowedCount", {
                    count: zone.allowedEggKeys.length,
                  })
                : t("domains.ui.allEggs")}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing(zone)}
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            >
              {t("domains.ui.configureRules")}
            </button>
          )}
        </article>
      ))}
      {!data.zones.length && (
        <p className="text-sm text-text-secondary">{t("domains.noZones")}</p>
      )}
      {editing && (
        <Modal
          open
          busy={busy}
          title={t("domains.ui.configureRules")}
          onClose={() => setEditing(null)}
        >
          <EggRuleForm
            zone={editing}
            eggs={data.eggs ?? []}
            busy={busy}
            onSave={(input, id) => {
              void onSave(input, id).then((ok) => {
                if (ok) setEditing(null);
              });
            }}
          />
        </Modal>
      )}
    </section>
  );
}
