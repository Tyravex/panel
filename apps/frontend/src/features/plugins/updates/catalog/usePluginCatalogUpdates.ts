import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/app/store/auth.store';
import { pluginsApi } from '../../api/pluginsApi';

export const PLUGIN_UPDATE_CHECK_INTERVAL = 15 * 60 * 1000;

export function usePluginCatalogUpdates({ automatic = false } = {}) {
  const actorId = useAuthStore(state => state.user?.id);
  const canRead = useAuthStore(state => !!state.user?.permissions?.includes('plugin:read'));
  return useQuery({
    queryKey: ['plugin-catalog-updates', actorId],
    queryFn: ({ signal }) => pluginsApi.catalogUpdates(signal),
    enabled: automatic && !!actorId && canRead,
    staleTime: PLUGIN_UPDATE_CHECK_INTERVAL,
    refetchOnMount: automatic ? 'always' : false,
    refetchOnWindowFocus: false,
    refetchInterval: automatic && actorId && canRead ? query => {
      const status = (query.state.error as { response?: { status?: number } } | null)?.response?.status;
      return status === 401 || status === 403 ? false : PLUGIN_UPDATE_CHECK_INTERVAL;
    } : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
}
