import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { projectsApi } from '@/api/resources';
import { resolveProject, useProjectStore } from '@/store/useProjectStore';
import { useSessionStore } from '@/store/useSessionStore';
import type { Project } from '@/types/api';

export function useProjects() {
  const serverId = useSessionStore((s) => s.serverId);
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const storedId = useProjectStore((s) => (serverId ? s.selected[serverId] : undefined));
  const select = useProjectStore((s) => s.select);

  const query = useQuery({
    queryKey: ['projects', serverId],
    queryFn: projectsApi.list,
    enabled: signedIn && !!serverId,
    staleTime: 5 * 60_000,
  });

  const projects = query.data ?? [];
  const project = resolveProject(projects, storedId);

  const choose = useCallback(
    (projectId: string) => {
      if (serverId) select(serverId, projectId);
    },
    [serverId, select],
  );

  return { ...query, projects, project, choose };
}

export function useCurrentProject(): Project | null {
  return useProjects().project;
}
