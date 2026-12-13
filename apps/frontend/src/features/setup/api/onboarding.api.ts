import type { SetupOnboardingState, SetupOnboardingCatalog, SetupOnboardingItemInput, SetupOnboardingItemOutcome, SetupPreferences } from "@shared/types";
import { api } from "@/shared/api/client";
const endpoint = "/admin/setup/onboarding";
export const onboardingApi = {
    state: (signal?: AbortSignal) => api.get<SetupOnboardingState>(endpoint, { signal }).then(response => response.data),
    catalog: (signal?: AbortSignal) => api.get<SetupOnboardingCatalog>(`${endpoint}/catalog`, { signal }).then(response => response.data),
    preferences: (preferences: SetupPreferences) => api.patch<SetupOnboardingState>(`${endpoint}/preferences`, preferences).then(response => response.data),
    item: (input: SetupOnboardingItemInput) => api.post<SetupOnboardingItemOutcome>(`${endpoint}/item`, input, { timeout: 70000 }).then(response => response.data),
    complete: () => api.post<SetupOnboardingState>(`${endpoint}/complete`, {}).then(response => response.data),
};
