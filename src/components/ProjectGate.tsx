import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { useProjects } from '@/hooks/useProject';
import type { Project } from '@/types/api';
import { EmptyState, ErrorState, Screen, SkeletonList } from './ui';

/**
 * Renders its children once a project is chosen, so screens can assume one exists.
 * When a route carries `?projectId=...` (for example from a notification tap), scopes to that
 * project directly and syncs the global selection only while this screen is focused.
 */
export function ProjectGate({ children }: { children: (project: Project) => ReactNode }) {
  const isFocused = useIsFocused();
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const { projects, project: activeProject, choose, isLoading, isFetching, error, refetch } =
    useProjects();
  const retriedRef = useRef<string | null>(null);
  const syncedRef = useRef<string | null>(null);

  const requested = projectId ? (projects.find((p) => p.id === projectId) ?? null) : null;

  useEffect(() => {
    if (!isFocused) {
      syncedRef.current = null;
      return;
    }
    if (!requested || requested.is_active === false) return;
    if (syncedRef.current === requested.id) return;
    syncedRef.current = requested.id;
    choose(requested.id);
  }, [isFocused, requested, choose]);

  useEffect(() => {
    if (
      isFocused &&
      projectId &&
      !requested &&
      !isLoading &&
      !isFetching &&
      retriedRef.current !== projectId
    ) {
      retriedRef.current = projectId;
      void refetch();
    }
  }, [isFocused, projectId, requested, isLoading, isFetching, refetch]);

  if (projectId) {
    if (requested) return <>{children(requested)}</>;
    const stillChecking = isLoading || isFetching || retriedRef.current !== projectId;
    return (
      <Screen>
        <View style={{ padding: 16 }}>
          {stillChecking ? (
            <SkeletonList rows={5} />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : (
            <EmptyState
              title="Project unavailable"
              description="This item belongs to a project your account cannot open."
            />
          )}
        </View>
      </Screen>
    );
  }

  if (activeProject) return <>{children(activeProject)}</>;
  return (
    <Screen>
      <View style={{ padding: 16 }}>
        {isLoading ? (
          <SkeletonList rows={5} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : (
          <EmptyState
            title="No projects"
            description="This account is not a member of any project yet. Ask an administrator to add you."
          />
        )}
      </View>
    </Screen>
  );
}
