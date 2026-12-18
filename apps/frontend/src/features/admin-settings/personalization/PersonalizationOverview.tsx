import { useState } from "react";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { BrandingSettingsCard } from "../branding/components/BrandingSettingsCard";

export function PersonalizationOverview() {
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  return <BrandingSettingsCard onDirtyChange={setDirty} />;
}
