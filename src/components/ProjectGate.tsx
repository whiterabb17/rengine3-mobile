import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useProjects } from '@/hooks/useProject';
import type { Project } from '@/types/api';
import { EmptyState, ErrorState, Screen, SkeletonList } from './ui';

/** Renders its children once a project is chosen, so screens can assume one exists. */
export function ProjectGate({ children }: { children: (project: Project) => ReactNode }) {
  const { project, isLoading, error, refetch } = useProjects();
  if (project) return <>{children(project)}</>;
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
