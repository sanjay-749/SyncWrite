import { create } from "zustand";
import { api } from "@/lib/api";
import { User } from "@/types";

interface AuthState {
  user: User | null;
  loading: boolean;
  initialized: boolean;
  setUser: (user: User | null) => void;
  fetchMe: () => Promise<User | null>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  initialized: false,

  setUser: (user) => set({ user, loading: false, initialized: true }),

  fetchMe: async () => {
    set({ loading: true });
    try {
      const { user } = await api.auth.me();
      set({ user, loading: false, initialized: true });
      return user;
    } catch {
      set({ user: null, loading: false, initialized: true });
      return null;
    }
  },

  logout: async () => {
    try {
      await api.auth.logout();
    } finally {
      set({ user: null, loading: false, initialized: true });
    }
  },
}));
