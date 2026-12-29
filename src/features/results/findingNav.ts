import { create } from 'zustand';

export interface FindingNavEntry {
  id: string;
  scanId?: string;
}

interface FindingNavState {
  ids: string[];
  entries: FindingNavEntry[];
  setIds: (ids: string[]) => void;
  setEntries: (entries: FindingNavEntry[]) => void;
}

/** The findings currently loaded in the explorer, so the finding screen can step previous/next. */
export const useFindingNav = create<FindingNavState>((set) => ({
  ids: [],
  entries: [],
  setIds: (ids) => set({ ids, entries: ids.map((id) => ({ id })) }),
  setEntries: (entries) => set({ entries, ids: entries.map((entry) => entry.id) }),
}));
