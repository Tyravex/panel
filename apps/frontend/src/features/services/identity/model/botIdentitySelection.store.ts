import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  isApplicationEnvironmentKey,
  type BotIdentitySelection,
} from "@shared/types";
const automatic: BotIdentitySelection = { source: "auto" };
export const defaultBotIdentitySelection = automatic;
export const useBotIdentitySelection = create<{
  byAccount: Record<string, Record<string, BotIdentitySelection>>;
  select: (
    accountId: number,
    serviceId: string,
    selection: BotIdentitySelection,
  ) => void;
}>()(
  persist(
    (set) => ({
      byAccount: {},
      select: (accountId, serviceId, selection) => {
        if (
          !["auto", "panel", "file"].includes(selection.source) ||
          (selection.key && !isApplicationEnvironmentKey(selection.key))
        )
          return;
        const safe: BotIdentitySelection = {
          source: selection.source,
          ...(selection.key ? { key: selection.key } : {}),
        };
        set((state) => ({
          byAccount: {
            ...state.byAccount,
            [accountId]: { ...state.byAccount[accountId], [serviceId]: safe },
          },
        }));
      },
    }),
    {
      name: "tyravex.bot-identity-sources.v1",
      partialize: (state) => ({ byAccount: state.byAccount }),
    },
  ),
);
