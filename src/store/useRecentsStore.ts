import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const LIMIT = 12;

export interface RecentTarget {
  id: string;
  value: string;
}

export interface RecentQuery {
  dimension: string;
  q: string;
}

export interface RecentScan {
  id: string;
  value: string;
}

interface RecentsState {
  targets: RecentTarget[];
  queries: RecentQuery[];
  scans: RecentScan[];
  rememberTarget: (target: RecentTarget) => void;
  rememberQuery: (query: RecentQuery) => void;
  rememberScan: (scan: RecentScan) => void;
}

function pushUnique<T>(list: T[], item: T, same: (a: T, b: T) => boolean): T[] {
  return [item, ...list.filter((x) => !same(x, item))].slice(0, LIMIT);
}

export const useRecentsStore = create<RecentsState>()(
  persist(
    (set) => ({
      targets: [],
      queries: [],
      scans: [],
      rememberTarget: (target) =>
        set((s) => ({ targets: pushUnique(s.targets, target, (a, b) => a.id === b.id) })),
      rememberQuery: (query) =>
        set((s) => ({
          queries: query.q.trim()
            ? pushUnique(s.queries, query, (a, b) => a.dimension === b.dimension && a.q === b.q)
            : s.queries,
        })),
      rememberScan: (scan) => set((s) => ({ scans: pushUnique(s.scans ?? [], scan, (a, b) => a.id === b.id) })),
    }),
    { name: 'rengine3.recents', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
