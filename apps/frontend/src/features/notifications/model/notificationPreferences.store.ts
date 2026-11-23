import { create } from 'zustand';
export const useNotificationPreferencesStore = create<{ ownerKey: string | null; showSuccess: boolean; revision: number }>(() => ({ ownerKey: null, showSuccess: true, revision: 0 }));
