import { useTranslation } from "react-i18next";

export function PlayerGameplayFields({
  target,
  mode,
  item,
  count,
  onChange,
}: {
  target: string;
  mode: string;
  item: string;
  count: string;
  onChange: (
    field: "target" | "mode" | "item" | "count",
    value: string,
  ) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <label className="text-sm">
        {t("services.minecraftTools.gameplay.target")}
        <input
          className="mc-input mt-2 w-full"
          value={target}
          maxLength={16}
          onChange={(e) => onChange("target", e.target.value)}
        />
      </label>
      <label className="text-sm">
        {t("services.minecraftTools.fields.gamemode")}
        <select
          className="mc-input mt-2 w-full"
          value={mode}
          onChange={(e) => onChange("mode", e.target.value)}
        >
          {["survival", "creative", "adventure", "spectator"].map((value) => (
            <option key={value} value={value}>
              {t(`services.minecraftTools.options.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        {t("services.minecraftTools.gameplay.item")}
        <input
          className="mc-input mt-2 w-full"
          value={item}
          maxLength={106}
          placeholder="minecraft:stone"
          onChange={(e) => onChange("item", e.target.value)}
        />
      </label>
      <label className="text-sm">
        {t("services.minecraftTools.gameplay.count")}
        <input
          className="mc-input mt-2 w-full"
          type="number"
          min={1}
          max={64}
          value={count}
          onChange={(e) => onChange("count", e.target.value)}
        />
      </label>
      <p className="text-xs text-text-secondary sm:col-span-2">
        {t("services.minecraftTools.gameplay.help")}
      </p>
    </div>
  );
}
