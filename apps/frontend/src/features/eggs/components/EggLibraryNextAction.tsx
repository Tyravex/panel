import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { EggCatalogItem } from "@shared/types";
import { eggAvailability } from "../lib/eggAvailability";

export const EggLibraryNextAction = ({
  egg,
  canManage,
}: {
  egg: EggCatalogItem;
  canManage: boolean;
}) => {
  const { t } = useTranslation();
  const state = eggAvailability(egg);
  const action =
    state === "repositoryBlocked"
      ? {
          to: `/admin/eggs/repositories/${egg.repository.id}`,
          label: "eggs.activation.checkRepository",
        }
      : !egg.isEnabled && canManage
        ? { to: `/admin/eggs/${egg.id}`, label: "eggs.activation.enableAction" }
        : null;
  return action ? (
    <Link
      className="rounded-lg bg-primary px-3 py-2 text-center font-semibold text-white"
      to={action.to}
    >
      {t(action.label)}
    </Link>
  ) : null;
};
