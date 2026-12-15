import { useCallback } from 'react';
import { useUser } from '@/shared/store/user';
import { reloadPluginLanguageResources } from '@/shared/i18n/model/availableLanguages';

export function usePluginUpdated(refresh: () => void) {
  const syncLanguage = useUser(state => state.syncActiveLanguage);
  return useCallback(() => {
    refresh();
    void reloadPluginLanguageResources().then(() => syncLanguage()).catch(error => {
      console.error('Failed to refresh language resources after plugin update:', error);
    });
  }, [refresh, syncLanguage]);
}
