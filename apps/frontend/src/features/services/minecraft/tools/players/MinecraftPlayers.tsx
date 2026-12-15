import { useState } from "react";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { useTranslation } from "react-i18next";
import type { MinecraftPlayersView, MinecraftToolsAvailability, MinecraftToolInput } from "@shared/types";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { useMinecraftAction } from "../hooks/useMinecraftAction";
import { MinecraftActionFeedback } from "../components/MinecraftActionFeedback";
import { MinecraftOperationConfirm } from "../components/MinecraftOperationConfirm";
import {
  filterPlayers,
  playerFilters,
  type PlayerFilter,
} from "./playerFilters";
import { PlayerGameplayFields } from "./PlayerGameplayFields";
export function MinecraftPlayers({
  id,
  admin,
  availability,
}: {
  id: string;
  admin: boolean;
  availability: MinecraftToolsAvailability;
}) {
  const { t } = useTranslation(),
    query = useMinecraftRead<MinecraftPlayersView>(
      id,
      "players",
      true,
      admin,
      true,
    ),
    action = useMinecraftAction(id, admin);
  const [name, setName] = useState(""),
    [uuid, setUuid] = useState(""),
    [search, setSearch] = useState(""),
    [reason, setReason] = useState(""),
    [limit, setLimit] = useState(50),
    [pending, setPending] = useState<MinecraftToolInput | null>(null);
  const [filter, setFilter] = useState<PlayerFilter>("all");
  const [gameplay, setGameplay] = useState({
    target: "",
    mode: "survival",
    item: "minecraft:stone",
    count: "1",
  });
  useUnsavedChanges(!!name || !!reason || !!uuid || action.isPending);
  const actions = availability.canModerate
    ? ["whitelist-add", "whitelist-remove", "ban", "pardon", "kick"]
    : [];
  if (availability.canOp) actions.push("op", "deop");
  if (availability.canTeleport) actions.push("teleport");
  if (availability.canGameplay) actions.push("gamemode", "heal", "feed");
  if (availability.canGive) actions.push("give");
  const players = filterPlayers(query.data?.players ?? [], filter, search);
  const operate = async (confirmation: string) => {
    if (!pending) return;
    try {
      await action.mutateAsync({
        operation: "player.action",
        input: { ...pending, confirmation },
      });
      setPending(null);
    } catch {
      /* Render the failure without repeating the command. */
    }
  };
  return (
    <div className="space-y-5">
      <p className="text-sm leading-6 text-text-secondary">
        {t("services.minecraftTools.playersHelp")}
      </p>
      {!query.data?.live && (
        <p
          role="note"
          className="rounded-xl border border-amber-400/25 p-3 text-sm text-amber-200"
        >
          {t("services.minecraftTools.playersNotLive")}
        </p>
      )}
      {!!actions.length && (
        <div className="grid gap-3 rounded-xl border border-border-subtle p-4 sm:grid-cols-2">
          <label className="text-sm">
            {t("services.minecraftTools.playerName")}
            <input
              className="mc-input mt-2 w-full"
              value={name}
              maxLength={16}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="text-sm">
            UUID
            <input
              className="mc-input mt-2 w-full"
              value={uuid}
              maxLength={36}
              onChange={(e) => setUuid(e.target.value)}
              placeholder={t("services.minecraftTools.optionalUuid")}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            {t("services.minecraftTools.reason")}
            <input
              className="mc-input mt-2 w-full"
              value={reason}
              maxLength={240}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {(availability.canTeleport ||
            availability.canGameplay ||
            availability.canGive) && (
            <PlayerGameplayFields
              {...gameplay}
              onChange={(field, value) =>
                setGameplay((previous) => ({ ...previous, [field]: value }))
              }
            />
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {actions.map((value) => (
              <button
                className="mc-button"
                key={value}
                disabled={
                  !name ||
                  !query.data ||
                  action.isPending ||
                  (["teleport", "gamemode", "heal", "feed", "give"].includes(
                    value,
                  ) &&
                    !query.data.live) ||
                  (value === "teleport" &&
                    !/^[A-Za-z0-9_]{1,16}$/.test(gameplay.target))
                }
                onClick={() =>
                  setPending({
                    revision: query.data?.revision,
                    name,
                    uuid: uuid || undefined,
                    reason,
                    action: value as MinecraftToolInput["action"],
                    target: value === "teleport" ? gameplay.target : undefined,
                    values:
                      value === "gamemode"
                        ? { mode: gameplay.mode }
                        : value === "give"
                          ? { item: gameplay.item, count: gameplay.count }
                          : undefined,
                  })
                }
              >
                {t(`services.minecraftTools.playerActions.${value}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      <MinecraftActionFeedback
        error={action.error ?? query.error}
        success={action.isSuccess && action.data?.confirmed !== false}
      />
      {action.data?.confirmed === false && (
        <p
          role="status"
          className="rounded-xl border border-amber-400/30 p-3 text-sm text-amber-200"
        >
          {t("services.minecraftTools.playerActionUnconfirmed")}
        </p>
      )}
      {typeof action.data?.reply === "string" && (
        <pre className="whitespace-pre-wrap break-words rounded-xl bg-background p-3 text-xs">
          {action.data.reply}
        </pre>
      )}
      <input
        className="mc-input w-full"
        value={search}
        aria-label={t("common.search")}
        placeholder={t("common.search")}
        onChange={(e) => {
          setSearch(e.target.value);
          setLimit(50);
        }}
      />
      <select
        className="mc-input"
        aria-label={t("services.minecraftTools.playerFilter")}
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value as PlayerFilter);
          setLimit(50);
        }}
      >
        {playerFilters.map((value) => (
          <option key={value} value={value}>
            {t(`services.minecraftTools.playerFilters.${value}`)}
          </option>
        ))}
      </select>
      <div className="space-y-3">
        {players.slice(0, limit).map((player) => (
          <article
            key={player.uuid ?? player.name}
            className="rounded-xl border border-border-subtle p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">
                  {player.name}{" "}
                  <span
                    className={
                      player.online === true
                        ? "text-xs text-emerald-300"
                        : "text-xs text-text-secondary"
                    }
                  >
                    {t(
                      `services.minecraftTools.playerStatus.${player.online === null ? "unknown" : player.online ? "online" : "offline"}`,
                    )}
                  </span>
                </h3>
                <p className="mt-1 break-all font-mono text-[11px] text-text-secondary">
                  {player.uuid ?? "—"}
                </p>
                <div className="mt-2 flex gap-2 text-xs">
                  {player.whitelisted && (
                    <span className="text-sky-300">
                      {t("services.minecraftTools.whitelisted")}
                    </span>
                  )}
                  {player.banned && (
                    <span className="text-red-300">
                      {t("services.minecraftTools.banned")}
                    </span>
                  )}
                  {player.operator && (
                    <span className="text-amber-300">OP</span>
                  )}
                </div>
              </div>
              {!!actions.length && (
                <button
                  type="button"
                  className="mc-button"
                  onClick={() => {
                    setName(player.name);
                    setUuid(player.uuid ?? "");
                  }}
                >
                  {t("services.minecraftTools.selectPlayer")}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {query.data && !players.length && (
        <p>{t("services.minecraftTools.noPlayers")}</p>
      )}
      {query.data && players.length > limit && (
        <button
          className="mc-button"
          onClick={() => setLimit((value) => value + 50)}
        >
          {t("services.minecraftTools.showMore")}
        </button>
      )}
      {pending && (
        <MinecraftOperationConfirm
          title={t(`services.minecraftTools.playerActions.${pending.action}`)}
          description={t("services.minecraftTools.playerActionHelp", {
            name: pending.name,
          })}
          serviceName={availability.serviceName}
          requireName={pending.action === "op" || pending.action === "deop"}
          destructive={["ban", "op", "deop"].includes(pending.action ?? "")}
          busy={action.isPending}
          onCancel={() => setPending(null)}
          onConfirm={(confirmation) => void operate(confirmation)}
        />
      )}
    </div>
  );
}
