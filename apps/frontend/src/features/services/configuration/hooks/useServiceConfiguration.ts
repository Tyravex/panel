import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/app/store/auth.store';
import { serviceConfigurationApi } from '../api/serviceConfigurationApi';

export const useServiceConfiguration = (id?: string) => {
  const userId = useAuthStore((state) => state.user?.id);
  const queryKey = ['owner-service-configuration', userId, id] as const;
  const query = useQuery({ queryKey, enabled: userId !== undefined && !!id,
    queryFn: ({ signal }) => serviceConfigurationApi.get(id!, signal), retry: false, refetchOnWindowFocus: false });
  return { ...query, queryKey };
};
