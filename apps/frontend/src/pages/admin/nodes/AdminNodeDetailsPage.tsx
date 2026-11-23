import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { NodeDomainNetwork } from '@/features/domains/NodeDomainNetwork';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, RefreshCw, Save, Server } from 'lucide-react';
import {
    nodesApi,
    type NodeRecord,
    type UpdateNodeRequest,
} from '@/features/nodes/api/nodesApi';
import { regionsApi } from '@/features/regions/api/regionsApi';
import { locationsApi } from '@/features/locations/api/locationsApi';
import type { RegionRecord, LocationRecord } from '@shared/types';
import { useAuthStore } from '@/app/store/auth.store';
import { useUnsavedChanges } from '@/shared/lib/useUnsavedChanges';

type NodeTab = 'overview' | 'settings' | 'agent' | 'network' | 'services' | 'tags';

const tabs: NodeTab[] = [
    'overview',
    'settings',
    'agent',
    'network',
    'services',
    'tags',
];

const getError = (reason: unknown, fallback: string): string => {
    if (typeof reason === 'object' && reason !== null && 'response' in reason) {
        const response = (reason as {
            response?: { data?: { message?: string | string[] } };
        }).response;

        const message = response?.data?.message;
        if (typeof message === 'string') return message;
        if (Array.isArray(message)) return message.join(', ');
    }

    return reason instanceof Error ? reason.message : fallback;
};

export const AdminNodeDetailsPage = () => {
    const permissions = useAuthStore((state) => state.user?.permissions);
    const canManage = !!permissions?.includes('node:manage');
    const canReadRegions = !!permissions?.includes('region:manage');
    const canReadLocations = !!permissions?.includes('location:manage');
    const canAssignLocation = canReadRegions && canReadLocations;
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { t } = useTranslation();

    const [node, setNode] = useState<NodeRecord | null>(null);
    const [regions, setRegions] = useState<RegionRecord[]>([]);
    const [locations, setLocations] = useState<LocationRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [tab, setTab] = useState<NodeTab>(() =>
        searchParams.get('tab') === 'settings' ? 'settings' : 'overview',
    );
    const [refreshKey, setRefreshKey] = useState(0);

    const [name, setName] = useState('');
    const [regionId, setRegionId] = useState('');
    const [locationId, setLocationId] = useState('');
    const [manualAllocation, setManualAllocation] = useState(true);
    const [automaticAllocation, setAutomaticAllocation] = useState(false);
    const unsaved = useUnsavedChanges(canManage && !loading && !!node && (
        name !== node.name || regionId !== (node.regionId ?? '') || locationId !== (node.locationId ?? '') ||
        manualAllocation !== node.manualAllocationEnabled || automaticAllocation !== node.automaticAllocationEnabled
    ));

    const applyNode = useCallback((record: NodeRecord) => {
        setNode(record);
        setName(record.name);
        setRegionId(record.regionId ?? '');
        setLocationId(record.locationId ?? '');
        setManualAllocation(record.manualAllocationEnabled);
        setAutomaticAllocation(record.automaticAllocationEnabled);
    }, []);

    const availableLocations = useMemo(
        () => locations.filter((location) => location.regionId === regionId),
        [locations, regionId],
    );

    useEffect(() => {
        if (!id) {
            setNode(null);
            setError(t('adminNodes.details.missingId'));
            setLoading(false);
            return;
        }

        const controller = new AbortController();

        const load = async () => {
            setLoading(true);
            setError('');
            setSuccess('');

            try {
                const [nodeRecord, regionRecords, locationRecords] = await Promise.all([
                    nodesApi.getById(id, controller.signal),
                    canReadRegions ? regionsApi.list(controller.signal) : Promise.resolve([]),
                    canReadLocations ? locationsApi.list(controller.signal) : Promise.resolve([]),
                ]);

                if (controller.signal.aborted) return;

                applyNode(nodeRecord);
                setRegions(regionRecords);
                setLocations(locationRecords);
            } catch (reason) {
                if (!controller.signal.aborted) {
                    setNode(null);
                    setError(getError(reason, t('adminNodes.unexpectedError')));
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };

        void load();

        return () => controller.abort();
    }, [id, refreshKey, applyNode, canReadRegions, canReadLocations, t]);

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!canManage || !id || !node || busy) return;

        const normalizedName = name.trim();

        if (!normalizedName || normalizedName.length > 100) {
            setError(t('adminNodes.details.invalidName'));
            setSuccess('');
            return;
        }

        if (!manualAllocation && !automaticAllocation) {
            setError(t('adminNodes.details.invalidAllocation'));
            setSuccess('');
            return;
        }

        if (
            canAssignLocation && (
                !regions.some((region) => region.id === regionId) ||
                !availableLocations.some((location) => location.id === locationId)
            )
        ) {
            setError(t('adminNodes.details.invalidAssignment'));
            setSuccess('');
            return;
        }

        const payload: UpdateNodeRequest = {
            name: normalizedName,
            ...(canAssignLocation ? { regionId, locationId } : {}),
            manualAllocationEnabled: manualAllocation,
            automaticAllocationEnabled: automaticAllocation,
        };

        setBusy(true);
        setError('');
        setSuccess('');

        try {
            await nodesApi.update(id, payload);
            const updated = await nodesApi.getById(id);
            applyNode(updated);
            setSuccess(t('adminNodes.details.saved'));
        } catch (reason) {
            setError(getError(reason, t('adminNodes.unexpectedError')));
        } finally {
            setBusy(false);
        }
    };

    const fieldClass =
        'w-full rounded-xl border border-border-subtle bg-surface px-4 py-3 text-text-primary disabled:opacity-50';

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <header className="space-y-4">
                <button
                    type="button"
                    onClick={() => navigate('/admin/nodes')}
                    className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
                >
                    <ArrowLeft size={16} aria-hidden="true" />
                    {t('adminNodes.details.back')}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <Server size={28} aria-hidden="true" />
                        <div>
                            <h1 className="text-3xl font-bold">
                                {node?.name ?? t('adminNodes.details.title')}
                            </h1>
                            <p className="mt-1 text-sm text-text-secondary">
                                {node?.id ?? ''}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => unsaved.requestAction(() => setRefreshKey((value) => value + 1))}
                        disabled={loading || busy}
                        className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-medium disabled:opacity-50"
                    >
                        <RefreshCw size={17} aria-hidden="true" />
                        {t('adminNodes.details.refresh')}
                    </button>
                </div>
            </header>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300"
                >
                    {error}
                </p>
            )}

            {success && (
                <p
                    role="status"
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-300"
                >
                    {success}
                </p>
            )}

            {loading ? (
                <p className="py-12 text-center text-text-secondary">
                    {t('adminNodes.details.loading')}
                </p>
            ) : node ? (
                <>
                    <nav
                        aria-label={t('adminNodes.details.title')}
                        className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
                    >
                        {tabs.map((item) => (
                            <button
                                key={item}
                                type="button"
                                onClick={() => {
                                    setTab(item);
                                    setError('');
                                    setSuccess('');
                                }}
                                aria-current={tab === item ? 'page' : undefined}
                                className={
                                    tab === item
                                        ? 'rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white'
                                        : 'rounded-xl border border-border-subtle bg-surface px-4 py-2 text-sm text-text-secondary'
                                }
                            >
                                {t(`adminNodes.tabs.${item}`)}
                            </button>
                        ))}
                    </nav>

                    {tab === 'overview' ? (
                        <section className="rounded-2xl border border-border-subtle bg-surface p-6">
                            <h2 className="text-xl font-semibold">
                                {t('adminNodes.tabs.overview')}
                            </h2>

                            <dl className="mt-5 grid gap-5 md:grid-cols-2">
                                <div>
                                    <dt className="text-sm text-text-secondary">{t('adminNodes.details.name')}</dt>
                                    <dd className="mt-1 font-medium">{node.name}</dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-text-secondary">{t('adminNodes.details.status')}</dt>
                                    <dd className="mt-1 font-medium">{t(`appearance.overview.nodeStatus.${node.status}`)}</dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-text-secondary">{t('adminNodes.details.region')}</dt>
                                    <dd className="mt-1 font-medium">
                                        {regions.find((region) => region.id === node.regionId)?.name ??
                                            node.regionId ?? t('adminNodes.details.unassigned')}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-text-secondary">{t('adminNodes.details.location')}</dt>
                                    <dd className="mt-1 font-medium">
                                        {locations.find((location) => location.id === node.locationId)?.name ??
                                            node.locationId ?? t('adminNodes.details.unassigned')}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-text-secondary">{t('adminNodes.details.manual')}</dt>
                                    <dd className="mt-1 font-medium">
                                        {node.manualAllocationEnabled ? 'ON' : 'OFF'}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-text-secondary">{t('adminNodes.details.automatic')}</dt>
                                    <dd className="mt-1 font-medium">
                                        {node.automaticAllocationEnabled ? 'ON' : 'OFF'}
                                    </dd>
                                </div>
                            </dl>
                        </section>
                    ) : tab === 'settings' ? (
                        <form onSubmit={(event) => void save(event)} className="space-y-6">
                            <fieldset disabled={!canManage} className="space-y-6">
                                <section className="rounded-2xl border border-border-subtle bg-surface p-6">
                                    <h2 className="mb-5 text-xl font-semibold">
                                        {t('adminNodes.tabs.settings')}
                                    </h2>

                                    <div className="grid gap-5 md:grid-cols-2">
                                        <div className="md:col-span-2">
                                            <label htmlFor="node-settings-name" className="mb-2 block text-sm font-medium">
                                                {t('adminNodes.details.name')}
                                            </label>
                                            <input
                                                id="node-settings-name"
                                                value={name}
                                                onChange={(event) => setName(event.target.value)}
                                                maxLength={100}
                                                required
                                                disabled={busy}
                                                className={fieldClass}
                                            />
                                        </div>

                                        <div>
                                            <label htmlFor="node-settings-region" className="mb-2 block text-sm font-medium">
                                                {t('adminNodes.details.region')}
                                            </label>
                                            <select
                                                id="node-settings-region"
                                                value={regionId}
                                                onChange={(event) => {
                                                    setRegionId(event.target.value);
                                                    setLocationId('');
                                                }}
                                                disabled={busy || !canAssignLocation}
                                                required
                                                className={fieldClass}
                                            >
                                                <option value="" disabled>{t('adminNodes.details.selectRegion')}</option>
                                                {!canReadRegions && regionId && <option value={regionId}>{regionId}</option>}
                                                {regions.map((region) => (
                                                    <option key={region.id} value={region.id}>
                                                        {region.name} ({region.code})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label htmlFor="node-settings-location" className="mb-2 block text-sm font-medium">
                                                {t('adminNodes.details.location')}
                                            </label>
                                            <select
                                                id="node-settings-location"
                                                value={locationId}
                                                onChange={(event) => setLocationId(event.target.value)}
                                                disabled={busy || !regionId || !canAssignLocation}
                                                required
                                                className={fieldClass}
                                            >
                                                <option value="" disabled>{t('adminNodes.details.selectLocation')}</option>
                                                {!canAssignLocation && locationId && <option value={locationId}>{locationId}</option>}
                                                {availableLocations.map((location) => (
                                                    <option key={location.id} value={location.id}>
                                                        {location.name} ({location.code})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </section>

                                <section className="rounded-2xl border border-border-subtle bg-surface p-6">
                                    <h2 className="text-xl font-semibold">{t('adminNodes.details.allocation')}</h2>

                                    <div className="mt-5 space-y-4">
                                        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle p-4">
                                            <span>
                                                <span className="block font-medium">{t('adminNodes.details.manual')}</span>
                                                <span className="mt-1 block text-sm text-text-secondary">
                                                    {t('adminNodes.details.manualDescription')}
                                                </span>
                                            </span>
                                            <input
                                                type="checkbox"
                                                checked={manualAllocation}
                                                disabled={busy}
                                                onChange={(event) => {
                                                    if (!event.target.checked && !automaticAllocation) return;
                                                    setManualAllocation(event.target.checked);
                                                }}
                                                className="h-5 w-5 accent-primary"
                                            />
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle p-4">
                                            <span>
                                                <span className="block font-medium">{t('adminNodes.details.automatic')}</span>
                                                <span className="mt-1 block text-sm text-text-secondary">
                                                    {t('adminNodes.details.automaticDescription')}
                                                </span>
                                            </span>
                                            <input
                                                type="checkbox"
                                                checked={automaticAllocation}
                                                disabled={busy}
                                                onChange={(event) => {
                                                    if (!event.target.checked && !manualAllocation) return;
                                                    setAutomaticAllocation(event.target.checked);
                                                }}
                                                className="h-5 w-5 accent-primary"
                                            />
                                        </label>
                                    </div>
                                </section>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={busy || !name.trim() || (canAssignLocation && (!regionId || !locationId))}
                                        className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white disabled:opacity-50"
                                    >
                                        <Save size={18} aria-hidden="true" />
                                        {busy ? t('adminNodes.details.saving') : t('adminNodes.details.save')}
                                    </button>
                                </div>
                            </fieldset>
                        </form>
                    ) : tab === 'network' ? <NodeDomainNetwork nodeId={node.id} /> : (
                        <section className="rounded-2xl border border-border-subtle bg-surface p-6">
                            <h2 className="text-xl font-semibold">
                                {t(`adminNodes.tabs.${tab}`)}
                            </h2>
                            <p className="mt-4 text-sm text-text-secondary">
                                {t('adminNodes.details.placeholder')}
                            </p>
                        </section>
                    )}
                </>
            ) : null}
        </div>
    );
};
