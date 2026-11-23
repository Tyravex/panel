import { create } from "zustand";
import type { User } from "@/entities/User";

interface AuthState {
  user: User | null;
  isLoading: boolean;
  sessionVersion: number;
  sessionExpired: boolean;

  setUser: (user: User | null) => void;
  logout: () => void;
  expireSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  sessionVersion: 0,
  sessionExpired: false,

  setUser: (user) =>
    set({
      user,
      isLoading: false,
      sessionExpired: false,
    }),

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
