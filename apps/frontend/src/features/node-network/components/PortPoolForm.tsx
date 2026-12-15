import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { NodePortPoolInput, NodeAddressView } from "@shared/types";
import { ServiceAddressSelect } from "./ServiceAddressSelect";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
export function PortPoolForm({
  busy,
  onSave,
  addresses = [],
}: {
  busy: boolean;
  onSave: (input: NodePortPoolInput) => Promise<boolean>;
  addresses?: NodeAddressView[];
}) {
  const { t } = useTranslation();
  const [addressId, setAddressId] = useState("");
  const [mode, setMode] = useState<"single" | "range">("single");
  const [value, setValue] = useState<NodePortPoolInput>({
    startPort: 25565,
    endPort: 25575,
    protocol: "tcp",
    label: "",
    isEnabled: true,
  });
  return (
    <form
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const selectedAddress =
          addressId || addresses.find((address) => address.isDefault)?.id;
        void onSave({
          ...value,
          ...(mode === "single" ? { endPort: value.startPort } : {}),
          ...(selectedAddress ? { addressId: selectedAddress } : {}),
        });
      }}
    >
      <h3 className="flex items-center gap-2 font-semibold">
        {t("network.addPool")}
        <InfoTip label={t("network.poolInfo")}>{t("network.poolHelp")}</InfoTip>
      </h3>
      <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
        <label className="text-sm">
          {t("network.portMode")}
          <select
            value={mode}
            onChange={(event) =>
              setMode(event.target.value as "single" | "range")
            }
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
          >
            <option value="single">{t("network.singlePort")}</option>
            <option value="range">{t("network.portRange")}</option>
          </select>
        </label>
        <ServiceAddressSelect
          value={addressId}
          addresses={addresses}
          onChange={setAddressId}
        />
        {(mode === "single"
          ? (["startPort"] as const)
          : (["startPort", "endPort"] as const)
        ).map((key) => (
          <label className="text-sm" key={key}>
            {t(mode === "single" ? "network.port" : `network.${key}`)}
            <input
              type="number"
              min={1024}
              max={65535}
              required
              value={value[key]}
              onChange={(event) =>
                setValue({ ...value, [key]: Number(event.target.value) })
              }
              className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
        ))}
        <label className="text-sm">
          {t("network.protocol")}
          <select
            value={value.protocol}
            onChange={(event) =>
              setValue({
                ...value,
                protocol: event.target.value as "tcp" | "udp",
              })
            }
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
          >
            <option value="tcp">TCP</option>
            <option value="udp">UDP</option>
          </select>
        </label>
        <label className="text-sm">
          {t("network.label")}
          <input
            maxLength={80}
            value={value.label}
            onChange={(event) =>
              setValue({ ...value, label: event.target.value })
            }
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
          />
        </label>
        <button className="justify-self-start rounded-xl bg-primary px-4 py-2 text-sm text-white">
          {t("network.addPool")}
        </button>
      </fieldset>
    </form>
  );
}
