import { Stack, useLocalSearchParams } from 'expo-router';
import { ProjectGate } from '@/components/ProjectGate';
import { EmptyState, Screen, SkeletonList } from '@/components/ui';
import { DIMENSION_SPECS, isDimension } from '@/config/surface';
import { notGranted, featureLabel } from '@/config/features';
import { ResultExplorer } from '@/features/results/ResultExplorer';
import { hasFeature, useSessionStore } from '@/store/useSessionStore';

export default function DimensionScreen() {
  const { dimension, q, scanId, targetId } = useLocalSearchParams<{
    dimension: string;
    q?: string;
    scanId?: string;
    targetId?: string;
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
        <ResultExplorer
          // A new dimension or deep-link query starts a fresh explorer state.
          key={`${dimension}:${q ?? ''}:${scanId ?? ''}:${targetId ?? ''}`}
          project={project}
          dimension={dimension}
          scanId={scanId}
          targetId={targetId}
          initialQuery={q}
        />
      )}
    </ProjectGate>
  );
}
