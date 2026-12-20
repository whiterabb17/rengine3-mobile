import { useCallback } from 'react';
import { useCurrentProject } from '@/hooks/useProject';
import { EMPTY_SCOPE, scopeKey, useScopeStore, type TargetScope } from '@/store/useScopeStore';
import { useSessionStore } from '@/store/useSessionStore';

/** The current project's target scope and a setter for it. */
export function useTargetScope() {
  const serverId = useSessionStore((s) => s.serverId);
  const projectId = useCurrentProject()?.id;
  const key = scopeKey(serverId, projectId);
  const scope = useScopeStore((s) => (key ? s.scopes[key] : undefined)) ?? EMPTY_SCOPE;
  const store = useScopeStore((s) => s.setScope);
  const setScope = useCallback((next: TargetScope) => key && store(key, next), [key, store]);
  return { scope, setScope };
}
