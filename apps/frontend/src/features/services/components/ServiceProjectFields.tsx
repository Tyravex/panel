import { useTranslation } from 'react-i18next';
import { serviceFieldClass } from '../lib/serviceForm';

type Project = { projectRepositoryUrl: string; projectRef: string; projectSubdirectory: string };
export const ServiceProjectFields = ({ value, onChange, commit }: {
  value: Project; onChange: (key: keyof Project, value: string) => void; commit?: string | null;
}) => {
  const { t } = useTranslation();
  return <section className="space-y-3 rounded-xl border border-border-subtle p-4 md:col-span-2">
    <h3 className="font-semibold">{t('adminServices.project.title')}</h3>
    {(['projectRepositoryUrl', 'projectRef', 'projectSubdirectory'] as const).map((key) => <label key={key} className="block space-y-2">
      <span>{t(`adminServices.project.${key}`)}</span>
      <input className={serviceFieldClass} value={value[key]} maxLength={key === 'projectRepositoryUrl' ? 255 : key === 'projectRef' ? 100 : 160}
        type={key === 'projectRepositoryUrl' ? 'url' : 'text'} placeholder={key === 'projectRef' ? t('adminServices.project.defaultBranch') : undefined}
        onChange={(event) => onChange(key, event.target.value)} />
    </label>)}
    {commit && <p className="break-all font-mono text-xs">{t('adminServices.project.commit')}: {commit}</p>}
    <p className="text-sm text-text-secondary">{t('adminServices.project.help')}</p>
    <p className="text-sm text-amber-300">{t('adminServices.project.diskPolicy')}</p>
  </section>;
};
