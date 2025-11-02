import { create } from 'zustand';
import type { Server } from '~types';

interface ConnectionState {
  isConnected: boolean;
  currentServer: Server | null;
  currentIP: string | null;
  servers: Server[];
  isLoading: boolean;
  error: string | null;
  setConnected: (connected: boolean) => void;
  setCurrentServer: (server: Server | null) => void;
  setCurrentIP: (ip: string | null) => void;
  setServers: (servers: Server[]) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  isConnected: false,
  currentServer: null,
  currentIP: null,
  servers: [],
  isLoading: false,
  error: null,
  setConnected: (connected) => set({ isConnected: connected }),
  setCurrentServer: (server) => set({ currentServer: server }),
  setCurrentIP: (ip) => set({ currentIP: ip }),
  setServers: (servers) => set({ servers }),
  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error }),
}));
