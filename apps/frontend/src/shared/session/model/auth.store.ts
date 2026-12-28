import { create } from "zustand";
import type { SessionUser } from "./types";

interface AuthState {
  user: SessionUser | null;
  isLoading: boolean;
  sessionVersion: number;
  sessionExpired: boolean;
  setUser: (user: SessionUser | null) => void;
  logout: () => void;
  expireSession: () => void;
}

/** One account/session identity shared by host features and reviewed plugin adapters. */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  sessionVersion: 0,
  sessionExpired: false,
  setUser: (user) => set({ user, isLoading: false, sessionExpired: false }),
  logout: () =>
    set((state) => ({
      user: null,
      isLoading: false,
      sessionVersion: state.sessionVersion + 1,
      sessionExpired: false,
    })),
  expireSession: () =>
    set((state) => ({
      user: null,
      isLoading: false,
      sessionVersion: state.sessionVersion + 1,
      sessionExpired: state.user !== null,
    })),
}));
