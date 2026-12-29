import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { scansApi, surfaceApi } from '@/api/resources';
import { ProjectGate } from '@/components/ProjectGate';
import { EmptyState, ErrorState, Screen, SkeletonList } from '@/components/ui';
import { DIMENSION_SPECS, dimensionFromServer, isDimension } from '@/config/surface';
import { notGranted, featureLabel } from '@/config/features';
import { ResultExplorer } from '@/features/results/ResultExplorer';
import { ScopeStrip } from '@/features/surface/ScopeStrip';
import { hasFeature, useFeature, useSessionStore } from '@/store/useSessionStore';
import type { Project } from '@/types/api';

export default function DimensionScreen() {
  const { dimension, q, scanId, targetId, mode } = useLocalSearchParams<{
    dimension: string;
    q?: string;
    scanId?: string;
    targetId?: string;
    mode?: string;
  }>();
  const user = useSessionStore((s) => s.user);
  if (!isDimension(dimension)) {
    return <EmptyState title="Unknown result type" description={String(dimension)} />;
  }
  const spec = DIMENSION_SPECS[dimension];
  const feature = spec.feature;
  if (feature && !user) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <SkeletonList rows={5} />
      </Screen>
    );
  }
  if (feature && !hasFeature(user, feature)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <EmptyState title="Not available" description={notGranted(featureLabel(feature))} />
      </Screen>
    );
  }
  return (
    <ProjectGate>
      {(project) => (
        <DimensionBody
          project={project}
          dimension={dimension}
          q={q}
          scanId={scanId}
          targetId={targetId}
          mode={mode}
        />
      )}
    </ProjectGate>
  );
}

function DimensionBody({
  project,
  dimension,
  q,
  scanId,
  targetId,
  mode,
}: {
  project: Project;
  dimension: import('@/config/surface').Dimension;
  q?: string;
  scanId?: string;
  targetId?: string;
  mode?: string;
}) {
  const canScan = useFeature('scans');
  const projectWide = !scanId && !targetId;
  const overview = useQuery({
    queryKey: ['surface', project.id],
    queryFn: () => surfaceApi.overview(project.id),
    enabled: projectWide,
  });
  const scan = useQuery({
    queryKey: ['scan', scanId, project.id],
    queryFn: () => scansApi.get(scanId!, project.id),
    enabled: !!scanId,
  });
  const coverage = (overview.data?.dimensions ?? []).find((row) => dimensionFromServer(row.dimension) === dimension);
  const spec = DIMENSION_SPECS[dimension];
  if (projectWide && overview.isLoading) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <SkeletonList rows={5} />
      </Screen>
    );
  }
  if (projectWide && overview.error) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <EmptyState
          title={`${spec.label} not loaded`}
          description={overview.error instanceof Error ? overview.error.message : 'Coverage not loaded.'}
          actionLabel="Retry"
          onAction={() => void overview.refetch()}
        />
      </Screen>
    );
  }
  if (scanId && scan.isLoading) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <SkeletonList rows={5} />
      </Screen>
    );
  }
  if (scanId && scan.error) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <ErrorState error={scan.error} onRetry={scan.refetch} />
      </Screen>
    );
  }
  if (projectWide && coverage && coverage.targets_covered === 0) {
    return (
      <Screen>
        <Stack.Screen options={{ title: spec.label }} />
        <EmptyState
          title="Not scanned"
          actionLabel={canScan ? 'Start scan' : undefined}
          onAction={
            canScan
              ? () =>
                  router.push({
                    pathname: '/scan/new',
                    params: { targetIds: (coverage.uncovered ?? []).map((row) => row.target_id).join(',') },
                  })
              : undefined
          }
        />
      </Screen>
    );
  }
  return (
    <Screen>
      <Stack.Screen options={{ title: spec.label }} />
      {projectWide && coverage ? (
        <ScopeStrip
          coverage={coverage}
          onScanUncovered={(ids) =>
            router.push({ pathname: '/scan/new', params: { targetIds: ids.join(',') } })
          }
        />
      ) : null}
      <ResultExplorer
        key={`${dimension}:${q ?? ''}:${scanId ?? ''}:${targetId ?? ''}:${mode ?? ''}`}
        project={project}
        dimension={dimension}
        scanId={scanId}
        targetId={targetId}
        initialQuery={q}
        initialView={mode === 'tree' ? 'tree' : undefined}
        census={scanId ? scan.data?.scope === 'full' : false}
        embedded
      />
    </Screen>
  );
}
