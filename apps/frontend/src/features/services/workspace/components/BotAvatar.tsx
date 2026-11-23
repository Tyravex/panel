import { useAuthStore } from '@/app/store/auth.store';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';

export function BotAvatar({ serviceId, running }: { serviceId: string; running: boolean }) {
  const userId = useAuthStore(state => state.user?.id);
  const [url, setUrl] = useState(''); const [failed, setFailed] = useState(false);
  const query = useQuery({ queryKey: ['bot-identity', serviceId, userId], enabled: running, retry: false, staleTime: 300000,
    queryFn: async ({ signal }) => (await api.get<{ name: string; avatarVersion: string | null } | null>(`/services/${encodeURIComponent(serviceId)}/bot-identity`, { signal })).data });
  useEffect(() => {
    if (!running || !query.data?.avatarVersion) return;
    let active = true; let created = ''; const controller = new AbortController(); setFailed(false);
    void api.get(`/services/${encodeURIComponent(serviceId)}/bot-identity/avatar`, { responseType: 'blob', signal: controller.signal }).then(result => {
      if (active) { created = URL.createObjectURL(result.data); setUrl(created); }
    }).catch(() => {});
    return () => { active = false; controller.abort(); if (created) URL.revokeObjectURL(created); setUrl(''); };
  }, [serviceId, userId, running, query.data?.avatarVersion]);
  if (!running || !url || failed) return null;
  return <img src={url} alt={query.data?.name ?? ''} title={query.data?.name} onError={() => setFailed(true)} className="absolute inset-0 size-full rounded-2xl object-cover"/>;
}
