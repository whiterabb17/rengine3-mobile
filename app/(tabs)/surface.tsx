import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { surfaceApi } from '@/api/resources';
import { ProjectGate } from '@/components/ProjectGate';
import { ScopeBar } from '@/components/ScopeBar';
import { useTargetScope } from '@/hooks/useTargetScope';
import { isEmptyScope } from '@/store/useScopeStore';
import { Card, ErrorState, ListRow, Screen, SkeletonList, StatCard, Text } from '@/components/ui';
import { DIMENSIONS, DIMENSION_SPECS, dimensionFromServer } from '@/config/surface';
import { useSessionStore, hasFeature } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import type { Project } from '@/types/api';
import { formatCount } from '@/utils/format';

export default function SurfaceTab() {
  return <ProjectGate>{(project) => <Surface project={project} />}</ProjectGate>;
}

function Surface({ project }: { project: Project }) {
  const c = useColors();
  const user = useSessionStore((s) => s.user);
  const scoped = !isEmptyScope(useTargetScope().scope);
  const overview = useQuery({
    queryKey: ['surface', project.id],
    queryFn: () => surfaceApi.overview(project.id),
  });

  const coverage = new Map(
    (overview.data?.dimensions ?? []).map((d) => [dimensionFromServer(d.dimension), d]),
  );
  const visible = DIMENSIONS.filter((d) => {
    const feature = DIMENSION_SPECS[d].feature;
    return !feature || hasFeature(user, feature);
  });

  return (
    <Screen scroll refreshing={overview.isRefetching} onRefresh={() => void overview.refetch()}>
      <ScopeBar />
      {overview.error ? <ErrorState error={overview.error} onRetry={overview.refetch} /> : null}
      {overview.data ? (
        <View style={styles.grid}>
          <StatCard label="Targets" value={overview.data.targets_total} />
          <StatCard label="Scans running" value={overview.data.live_scans} />
          <StatCard label="Exposures" value={overview.data.exposures} accent={overview.data.exposures ? c.warning : undefined} />
          <StatCard label="CVEs" value={overview.data.cves} accent={overview.data.cves ? c.destructive : undefined} />
        </View>
      ) : overview.isLoading ? (
        <SkeletonList rows={2} height={70} />
      ) : null}

      <Card title="Dimensions" padded>
        <Text variant="caption" tone="muted">
          Results from the latest scan of every target. Search each with the reNgine query language.
          {scoped ? ' Lists below follow the scope; totals here cover the whole project.' : ''}
        </Text>
      </Card>

      {visible.map((d) => {
        const spec = DIMENSION_SPECS[d];
        const Icon = spec.icon;
        const cov = coverage.get(d);
        return (
          <ListRow
            key={d}
            title={spec.label}
            subtitle={
              cov
                ? `${formatCount(cov.total)}${cov.total_capped ? '+' : ''} ${cov.total === 1 ? cov.noun : cov.noun_plural} · ${cov.targets_covered}/${cov.targets_total} targets`
                : overview.isLoading
                  ? 'Loading…'
                  : undefined
            }
            leading={
              <View style={[styles.icon, { backgroundColor: c.accent }]}>
                <Icon size={18} color={c.primary} />
              </View>
            }
            onPress={() => router.push({ pathname: '/surface/[dimension]', params: { dimension: d } })}
          />
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
