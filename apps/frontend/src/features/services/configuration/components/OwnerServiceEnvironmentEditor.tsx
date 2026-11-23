import { useAuthStore } from '@/app/store/auth.store';
import { ServiceEnvironmentForm } from '../../environment/ServiceEnvironmentForm';
import { ownerServiceEnvironmentApi } from '../../api/serviceEnvironmentApi';

export const OwnerServiceEnvironmentEditor = ({ serviceId, disabled, onSaved, onEditingChange }: {
  serviceId: string; disabled: boolean; onSaved: () => Promise<unknown>;
  onEditingChange?: (blocked: boolean) => void;
}) => { const actorId=useAuthStore(state=>state.user?.id); return <ServiceEnvironmentForm key={`${serviceId}:${actorId}`} serviceId={serviceId} api={ownerServiceEnvironmentApi} disabled={disabled} onSaved={onSaved} onEditingChange={onEditingChange} />; };
