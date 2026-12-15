import { getFrontendPlugins } from "@/features/plugins/sdk/registry";
import i18n from 'i18next';
import { getApiErrorMessage } from '@/shared/lib/errors/getApiErrorMessage';

export function roleErrorMessage(error: unknown) {
  const message = getApiErrorMessage(error);
  if (message === "PLUGIN_ROLE_OWNERSHIP_UNAVAILABLE") return i18n.t("ownershipUnavailable", {ns:"plugin-management"});
  for (const plugin of getFrontendPlugins()) {
    const translated=plugin.error?.(message, i18n.t.bind(i18n));
    if(translated) return translated;
  }
  return message;
}
