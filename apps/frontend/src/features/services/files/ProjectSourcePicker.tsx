import { useTranslation } from 'react-i18next';
import { serviceSelectClass } from '../lib/serviceForm';
export type ProjectSourceType = 'FILES' | 'APPLICATION' | 'GIT';
export const ProjectSourcePicker = ({ value, onChange }: { value: ProjectSourceType; onChange: (value: ProjectSourceType) => void }) => {
  const { t } = useTranslation();
  return <section className="space-y-2 rounded-xl border border-primary/30 p-4 md:col-span-2"><label className="block space-y-2"><span className="font-semibold">{t('services.sources.title')}</span><select className={serviceSelectClass} value={value} onChange={(event) => onChange(event.target.value as ProjectSourceType)}>{(['FILES', 'APPLICATION', 'GIT'] as const).map((source) => <option key={source} value={source}>{t(`services.sources.${source}`)}</option>)}</select></label><p className="text-sm text-text-secondary">{t(`services.sources.help.${value}`)}</p></section>;
};
