import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useServiceFavorites } from "../../favorites/model/serviceFavorites.store";

export function ServiceCardFavorite({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const selected = useServiceFavorites((state) =>
    userId ? !!state.byUser[userId]?.includes(id) : false,
  );
  const toggle = useServiceFavorites((state) => state.toggle);
  const label = t(selected ? "dashboard.cards.unpin" : "dashboard.cards.pin", {
    name,
  });
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={selected}
      disabled={!userId}
      onClick={() => {
        if (userId) toggle(userId, id);
      }}
      className={`flex size-9 items-center justify-center rounded-xl border bg-slate-950/70 shadow-sm backdrop-blur-sm transition-colors focus-visible:outline focus-visible:outline-primary disabled:opacity-40 ${selected ? "border-amber-300/40 text-amber-300" : "border-white/15 text-slate-200 hover:border-primary/60 hover:text-primary"}`}
    >
      <Star
        size={17}
        fill={selected ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}
