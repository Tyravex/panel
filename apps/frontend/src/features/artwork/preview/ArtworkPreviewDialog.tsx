import { Modal } from "@/shared/ui/dialog/Modal";
import { useTranslation } from "react-i18next";
import type { ArtworkAsset, ArtworkChoice, ArtworkLibrary } from "@shared/types";
import { artworkUrl } from "../artwork.api";
import { targetDetails } from "../assignments/artworkTargets";
import { ArtworkLivePreview } from "./ArtworkLivePreview";
import { draftPreview, initialArtworkDraft } from "../editor/artworkDraft";
export function ArtworkPreviewDialog({
  item,
  library,
  onClose,
}: {
  item: ArtworkChoice | ArtworkAsset | null;
  library: ArtworkLibrary;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  if (!item) return null;
  const resolved =
    "targetKind" in item
      ? draftPreview(library, initialArtworkDraft(library, item), item.id)
      : null;
  return (
    <Modal
      open
      title={item.name}
      description={
        "targetKind" in item
          ? targetDetails(item, library).name
          : `${item.width} × ${item.height}`
      }
      onClose={onClose}
    >
      {"targetKind" in item ? (
        <ArtworkLivePreview
          name={resolved?.name ?? targetDetails(item, library).name}
          category={
            resolved?.category || t(`appearance.targets.${item.targetKind}`)
          }
          categoryKey={resolved?.categoryKey}
          eggKey={resolved?.eggKey}
          artwork={resolved?.effective ?? item}
        />
      ) : (
        <img
          src={artworkUrl(item.id)}
          alt={item.name}
          className="mx-auto max-h-[65vh] max-w-full rounded-xl object-contain"
        />
      )}
    </Modal>
  );
}
