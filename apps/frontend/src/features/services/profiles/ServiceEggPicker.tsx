import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ServiceEggOption } from '../api/adminServicesApi';
import { serviceSelectClass } from '../lib/serviceForm';

export const ServiceEggPicker = ({ eggs, value, category, loading, fallbackName, canReadCatalog, onChange }: {
  eggs: ServiceEggOption[]; value: string; category: string; loading: boolean; fallbackName?: string;
  canReadCatalog: boolean; onChange: (id: string) => void;
}) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const available = eggs.filter((egg) => egg.manifest.category === category);
  const matches = available.filter((egg) => egg.id === value || `${egg.name} ${egg.manifest.description ?? ''} ${egg.manifest.catalog?.profiles.map((profile) => profile.name).join(' ') ?? ''}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <section className="space-y-3 rounded-xl border border-border-subtle p-4 md:col-span-2">
    <label className="block space-y-2"><span>{t('services.profiles.eggSearch')}</span><input type="search" className={serviceSelectClass} value={search} onChange={(event) => setSearch(event.target.value)} disabled={loading} /></label>
    <label className="block space-y-2"><span>{t('services.profiles.eggSelect')}</span><select className={serviceSelectClass} value={value} disabled={loading} onChange={(event) => onChange(event.target.value)}>
      <option value="">{t('adminServices.noEgg')}</option>
      {value && !available.some((egg) => egg.id === value) && <option value={value}>{fallbackName ?? value}</option>}
      {matches.map((egg) => <option key={egg.id} value={egg.id}>{egg.name} · {egg.version}</option>)}
    </select></label>
    {!loading && !available.length && <p role="status">{t('services.profiles.noEggs')}</p>}
    <p className="text-sm text-text-secondary">{t('services.profiles.approvedOnly')}</p>
    {canReadCatalog && <Link className="inline-block text-primary underline" to="/admin/eggs/repositories">{t('services.profiles.openCatalog')}</Link>}
  </section>;
};
