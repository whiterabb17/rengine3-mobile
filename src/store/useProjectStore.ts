import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Project } from '@/types/api';

interface ProjectState {
  projects: Project[];
  /** The chosen project per saved server, so switching servers restores each choice. */
  selected: Record<string, string>;
  setProjects: (projects: Project[]) => void;
  select: (serverId: string, projectId: string) => void;
  forgetServer: (serverId: string) => void;
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set) => ({
      projects: [],
      selected: {},
      setProjects: (projects) => set({ projects }),
      select: (serverId, projectId) =>
        set((s) =>
          s.selected[serverId] === projectId
            ? s
            : { selected: { ...s.selected, [serverId]: projectId } },
        ),
      forgetServer: (serverId) =>
        set((s) => {
          const { [serverId]: _dropped, ...rest } = s.selected;
          return { selected: rest };
        }),
    }),
    {
      name: 'rengine3.projects',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ selected }) => ({ selected }),
    },
  ),
);

/** The stored choice when it is still a project the user can open, else the first one. */
export function resolveProject(
  projects: Project[],
  storedId: string | undefined,
): Project | null {
  const active = projects.filter((p) => p.is_active !== false);
  const pool = active.length ? active : projects;
  return pool.find((p) => p.id === storedId) ?? pool[0] ?? null;
}
