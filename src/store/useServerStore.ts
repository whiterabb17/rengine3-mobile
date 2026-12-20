import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isHttps, normalizeServerUrl } from '@/api/url';

/** A saved reNgine instance. Tokens never live here; they sit in secure-store per server id. */
export interface Server {
  id: string;
  label: string;
  url: string;
  username: string;
  /** The user confirmed this server may be reached over plain http. Never set for https servers. */
  allowHttp?: boolean;
}

interface ServerState {
  servers: Server[];
  activeId: string | null;
  hydrated: boolean;
  upsert: (server: Omit<Server, 'id'> & { id?: string }) => Server;
  remove: (id: string) => void;
  setActive: (id: string | null) => void;
  rename: (id: string, label: string) => void;
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const useServerStore = create<ServerState>()(
  persist(
    (set, get) => ({
      servers: [],
      activeId: null,
      hydrated: false,
      upsert: (input) => {
        const url = normalizeServerUrl(input.url);
        const existing = get().servers.find(
          (s) => s.id === input.id || (s.url === url && s.username === input.username),
        );
        const server: Server = {
          id: existing?.id ?? input.id ?? newId(),
          label: input.label || existing?.label || url.replace(/^https?:\/\//, ''),
          url,
          username: input.username,
          allowHttp: isHttps(url) ? undefined : (input.allowHttp ?? existing?.allowHttp ?? false),
        };
        set((s) => ({
          servers: existing
            ? s.servers.map((x) => (x.id === server.id ? server : x))
            : [...s.servers, server],
        }));
        return server;
      },
      remove: (id) =>
        set((s) => ({
          servers: s.servers.filter((x) => x.id !== id),
          activeId: s.activeId === id ? null : s.activeId,
        })),
      setActive: (activeId) => set({ activeId }),
      rename: (id, label) =>
        set((s) => ({ servers: s.servers.map((x) => (x.id === id ? { ...x, label } : x)) })),
    }),
    {
      name: 'rengine3.servers',
      storage: createJSONStorage(() => AsyncStorage),
      version: 2,
      // Servers saved before the opt-in existed keep working over http; new ones must confirm.
      migrate: (persisted, version) => {
        const state = persisted as { servers?: Server[]; activeId?: string | null };
        if (version < 2 && state.servers) {
          state.servers = state.servers.map((s) => (isHttps(s.url) ? s : { ...s, allowHttp: true }));
        }
        return state as ServerState;
      },
      partialize: ({ servers, activeId }) => ({ servers, activeId }),
      onRehydrateStorage: () => () => useServerStore.setState({ hydrated: true }),
    },
  ),
);

export function activeServer(): Server | null {
  const { servers, activeId } = useServerStore.getState();
  return servers.find((s) => s.id === activeId) ?? null;
}

export function useActiveServer(): Server | null {
  return useServerStore((s) => s.servers.find((x) => x.id === s.activeId) ?? null);
}
