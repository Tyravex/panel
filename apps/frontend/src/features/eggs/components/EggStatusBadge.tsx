import { CheckCircle2, CirclePause, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const EggStatusBadge = ({ label, tone }: { label: string; tone: 'success' | 'warning' | 'muted' | 'danger' }) => {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? ShieldAlert : CirclePause;
  const colors = { success: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300', warning: 'border-amber-400/30 bg-amber-400/10 text-amber-300', muted: 'border-slate-400/30 bg-slate-400/10 text-slate-300', danger: 'border-rose-400/30 bg-rose-400/10 text-rose-300' };
  const { t } = useTranslation();
  return <span className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${colors[tone]}`}><Icon size={16} aria-hidden="true" />{t(label)}</span>;
};
