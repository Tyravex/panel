import { useAuthStore } from '@/app/store/auth.store';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ServerFileEditor } from '@/features/service-files/components/ServerFileEditor';
import { workspaceCommand, decodeText, uploadRuntimeFile, type FileContent } from '@/features/services/workspace/api/workspaceApi';
import { workspaceError } from '@/features/services/workspace/lib/workspaceError';

export function ServiceFileEditorPage() {
  const userId = useAuthStore(state => state.user?.id);
  const { id = '' } = useParams(); const [params] = useSearchParams(); const path = params.get('path') ?? ''; const navigate = useNavigate(); const client = useQueryClient(); const { t } = useTranslation();
  const query = useQuery({ queryKey: ['runtime-file-content', id, path, userId], queryFn: async ({ signal }) => {
    const data = await workspaceCommand<FileContent>(id, 'files.read', { path }, signal);
    return { ...data, text: decodeText(data.contentBase64) };
  }, enabled: !!id && path.startsWith('/'), retry: false, refetchOnWindowFocus: false, staleTime: Infinity, gcTime: 0 });
  return <div className="space-y-4"><Link to={`/services/${id}?section=files`} className="text-primary">← {t('services.live.files')}</Link>
    {query.isPending ? <p>{t('common.loading')}</p> : query.isError ? <p role="alert">{workspaceError(query.error, t)}</p>
    : <LoadedEditor key={`${id}:${path}:${query.data.revision}`} data={query.data} path={path} back={() => navigate(`/services/${id}?section=files`)} save={async (content, hash) => {
      const result = await uploadRuntimeFile(id, path, new File([content], path.split('/').pop() || 'file'), hash);
      await client.invalidateQueries({ queryKey: ['runtime-files', id] }); return result.data.sha256;
    }}/>}
  </div>;
}
function LoadedEditor({ data, path, back, save }: { data: FileContent & { text: string }; path: string; back: () => void; save: (text: string, hash: string) => Promise<string> }) {
  const [hash, setHash] = useState(data.sha256);
  return <ServerFileEditor fileName={path.split('/').pop() ?? path} filePath={path} initialContent={data.text} isDemoMode={false} writable onBack={back} onSave={async text => setHash(await save(text, hash))}/>;
}
