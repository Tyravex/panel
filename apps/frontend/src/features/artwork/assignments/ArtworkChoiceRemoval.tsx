import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import type { ArtworkChoice } from "@shared/types";
import { api } from "@/shared/api/client";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { sourceTarget } from "./artworkTargets";

export function ArtworkChoiceRemoval({ choice }: { choice: ArtworkChoice }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () =>
      api.delete(`/admin/artwork/choices/${encodeURIComponent(choice.id)}`),
    onSuccess: async () => {
      setOpen(false);
      await Promise.all(
        ["admin-artwork", "egg-artwork", "service-artwork"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  return (
    <>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 text-rose-300"
        onClick={() => {
          remove.reset();
          setOpen(true);
        }}
      >
        <Trash2 size={14} />
        {t("appearance.artworkUi.removeAssignment")}
      </button>
      <ConfirmDialog
        open={open}
        busy={remove.isPending}
        destructive
        title={t("appearance.artworkUi.removeAssignment")}
        description={
          <div className="space-y-3">
            <p>
              {t(
                sourceTarget(choice)
                  ? "appearance.artworkUi.removeSourceHelp"
                  : "appearance.artworkUi.removeAssignmentHelp",
                { name: choice.name },
              )}
            </p>
            {remove.isError && (
              <p role="alert" className="text-rose-300">
                {t(`appearance.errors.${getApiErrorMessage(remove.error)}`, {
                  defaultValue: t("appearance.failed"),
                })}
              </p>
            )}
          </div>
        }
        confirmLabel={t("appearance.artworkUi.remove")}
        onCancel={() => setOpen(false)}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}
