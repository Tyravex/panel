import axios from 'axios';
import type { SetupChecks, SetupInput, SetupStatus } from '@shared/types';
import { api } from '@/shared/api/client';
// First-run requests never invoke session recovery or retain a setup token.
const client = axios.create({ baseURL: api.defaults.baseURL, timeout: 8000 });
export const setupStatus = async (signal?: AbortSignal): Promise<SetupStatus> => {
    try {
        const { data } = await client.get<SetupStatus>('/setup/status', { signal });
        if (typeof data.required !== 'boolean' || typeof data.ready !== 'boolean' ||
            !['en', 'pl'].includes(data.defaultLanguage) || typeof data.timeZone !== 'string' || data.timeZone.length > 100)
            throw new Error('Invalid setup status');
        return data;
    }
    catch (error) {
        // Older panel builds have no setup endpoint; never infer a fresh installation.
        if (axios.isAxiosError(error) && error.response?.status === 404)
            return { required: false, ready: true, defaultLanguage: 'en', timeZone: '' };
        throw error;
    }
};
export const setupChecks = async (token: string) => (await client.get<SetupChecks>('/setup/checks', { headers: { 'X-Tyravex-Setup-Token': token } })).data;
export const finishSetup = async (token: string, input: SetupInput) => (await client.post('/setup/complete', input, { timeout: 70000, headers: { 'X-Tyravex-Setup-Token': token } })).data as {
    completed: boolean;
};
