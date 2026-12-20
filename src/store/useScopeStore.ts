import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** A named server id, so chips can render without a refetch. */
export interface ScopeRef {
  id: string;
  name: string;
}

/**
 * Narrows project views to some targets, mirroring the web app's scope bar:
 * any number of targets, or one organization, or one tag.
 */
export interface TargetScope {
  targets: ScopeRef[];
  organization: ScopeRef | null;
  tag: ScopeRef | null;
}

export const EMPTY_SCOPE: TargetScope = { targets: [], organization: null, tag: null };

interface ScopeState {
  /** Keyed by `${serverId}:${projectId}`; a project's scope survives restarts. */
  scopes: Record<string, TargetScope>;
  setScope: (key: string, scope: TargetScope) => void;
  clear: (key: string) => void;
  /** Drops every remembered scope of one server. */
  forgetServer: (serverId: string) => void;
}

export const scopeKey = (serverId: string | null, projectId: string | null | undefined) =>
  serverId && projectId ? `${serverId}:${projectId}` : null;

export const useScopeStore = create<ScopeState>()(
  persist(
    (set) => ({
      scopes: {},
      setScope: (key, scope) =>
        set((s) => {
          const scopes = { ...s.scopes };
          if (isEmptyScope(scope)) delete scopes[key];
          else scopes[key] = scope;
          return { scopes };
        }),
      clear: (key) =>
        set((s) => {
          const scopes = { ...s.scopes };
          delete scopes[key];
          return { scopes };
        }),
      forgetServer: (serverId) =>
        set((s) => ({
          scopes: Object.fromEntries(Object.entries(s.scopes).filter(([k]) => !k.startsWith(serverId + ':'))),
        })),
    }),
    { name: 'rengine3.scope', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

export function isEmptyScope(scope: TargetScope | null | undefined): boolean {
  return !scope || (!scope.targets.length && !scope.organization && !scope.tag);
}

export function toggleTarget(scope: TargetScope, target: ScopeRef): TargetScope {
  const has = scope.targets.some((t) => t.id === target.id);
  return {
    ...scope,
    targets: has ? scope.targets.filter((t) => t.id !== target.id) : [...scope.targets, target],
  };
}

/** One organization at a time; picking the current one clears it. */
export function pickOrganization(scope: TargetScope, organization: ScopeRef): TargetScope {
  return { ...scope, organization: scope.organization?.id === organization.id ? null : organization };
}

export function pickTag(scope: TargetScope, tag: ScopeRef): TargetScope {
  return { ...scope, tag: scope.tag?.id === tag.id ? null : tag };
}

/** The query parameters the API's `target_filter` dependency reads. */
export function scopeParams(scope: TargetScope | null | undefined): Record<string, string | string[]> {
  if (!scope) return {};
  const params: Record<string, string | string[]> = {};
  if (scope.targets.length) params.target_id = scope.targets.map((t) => t.id);
  if (scope.organization) params.organization_id = scope.organization.id;
  if (scope.tag) params.tag_id = scope.tag.id;
  return params;
}

/** A stable cache key part: ids only, sorted, so chip order never refetches. */
export function scopeSignature(scope: TargetScope | null | undefined): string {
  if (isEmptyScope(scope)) return 'all';
  const s = scope as TargetScope;
  return [
    s.targets.map((t) => t.id).sort().join(','),
    s.organization?.id ?? '',
    s.tag?.id ?? '',
  ].join('|');
}

export function describeScope(scope: TargetScope | null | undefined): string {
  if (isEmptyScope(scope)) return 'All targets';
  const s = scope as TargetScope;
  const parts: string[] = [];
  if (s.targets.length === 1) parts.push(s.targets[0].name);
  else if (s.targets.length > 1) parts.push(`${s.targets.length} targets`);
  if (s.organization) parts.push(s.organization.name);
  if (s.tag) parts.push(`#${s.tag.name}`);
  return parts.join(' · ');
}
