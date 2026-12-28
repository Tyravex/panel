import { useAuthStore } from "@/shared/session/model/auth.store";
import { useBrandingSettings } from "../hooks/useBrandingSettings";
import { useBrandingPreview } from "../hooks/useBrandingPreview";
import { BrandingWorkspace } from "./BrandingWorkspace";

export function BrandingSettingsCard({
  onDirtyChange,
}: {
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const canManage = useAuthStore(
    (state) => !!state.user?.permissions?.includes("settings:manage"),
  );
  const form = useBrandingSettings(onDirtyChange);
  const logo = useBrandingPreview(
    form.images.logo,
    form.baseline?.logoUrl ?? null,
  );
  const icon = useBrandingPreview(
    form.images.icon,
    form.baseline?.iconUrl ?? null,
  );
  const background = useBrandingPreview(
    form.images.background,
    form.baseline?.loginBackgroundUrl ?? null,
  );
  return (
    <BrandingWorkspace
      form={form}
      logo={logo}
      icon={icon}
      background={background}
      disabled={!canManage || form.busy || !form.baseline}
    />
  );
}
