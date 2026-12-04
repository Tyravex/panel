import { Menu, MenuButton, MenuItems, MenuItem } from "@headlessui/react";
import { MoreHorizontal, Pencil, Settings2, Image, Link2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function ServiceCardMenu({
  id,
  name,
  onEdit,
  onEditLinks,
}: {
  id: string;
  name: string;
  onEdit: () => void;
  onEditLinks: () => void;
}) {
  const { t } = useTranslation();
  const itemClass =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm data-focus:bg-primary/10 data-focus:text-primary";
  return (
    <Menu>
      <MenuButton
        aria-label={t("dashboard.cards.actions", { name })}
        title={t("services.workspace.moreActions")}
        className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-950/70 text-slate-200 shadow-sm backdrop-blur-sm hover:border-primary/60 hover:text-primary focus-visible:outline focus-visible:outline-primary"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        className="z-50 w-64 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-xl [--anchor-gap:6px]"
      >
        <MenuItem>
          <button type="button" onClick={onEditLinks} className={itemClass}>
            <Link2 size={16} aria-hidden="true" />
            {t("dashboard.cards.editLinks")}
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button" onClick={onEdit} className={itemClass}>
            <Pencil size={16} aria-hidden="true" />
            {t("services.description.edit")}
          </button>
        </MenuItem>
        <MenuItem>
          <Link to={`/services/${id}/configuration`} className={itemClass}>
            <Settings2 size={16} aria-hidden="true" />
            {t("services.configuration.title")}
          </Link>
        </MenuItem>
        <MenuItem>
          <Link
            to={`/services/${id}/configuration#service-artwork`}
            className={itemClass}
          >
            <Image size={16} aria-hidden="true" />
            {t("appearance.artwork")}
          </Link>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
