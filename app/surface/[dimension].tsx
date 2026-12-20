import { Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { resultsApi, type ResultScope } from '@/api/resources';
import { PagedList } from '@/components/PagedList';
import { ProjectGate } from '@/components/ProjectGate';
import {
  EndpointRowView,
  IpRow,
  SecretRow,
  ServiceRow,
  SoftwareRow,
  VulnerabilityRow,
  WebAssetRow,
} from '@/components/ResultRows';
import { EmptyState, Screen, SearchBar, SkeletonList, Text } from '@/components/ui';
import { DIMENSION_SPECS, isDimension, type Dimension } from '@/config/surface';
import { useSearchQuery } from '@/hooks/usePagedQuery';
import { hasFeature, useSessionStore } from '@/store/useSessionStore';
import type { Project, SearchPage } from '@/types/api';
import { formatCount } from '@/utils/format';

type Row = { id?: string | number; ip?: string | null };

const FETCHERS: Record<Dimension, (scope: ResultScope, q: string, offset: number) => Promise<SearchPage<Row>>> = {
  web_assets: resultsApi.webAssets,
  endpoints: resultsApi.endpoints,
  services: resultsApi.services,
  ips: resultsApi.ips,
  vulnerabilities: resultsApi.vulnerabilities,
  software: resultsApi.software,
  secrets: resultsApi.secrets,
};

const RENDERERS: Record<Dimension, (item: never, projectId: string) => ReactElement> = {
  web_assets: (item) => <WebAssetRow item={item} />,
  endpoints: (item) => <EndpointRowView item={item} />,
  services: (item) => <ServiceRow item={item} />,
  ips: (item) => <IpRow item={item} />,
  vulnerabilities: (item, projectId) => <VulnerabilityRow item={item} projectId={projectId} />,
  software: (item) => <SoftwareRow item={item} />,
  secrets: (item) => <SecretRow item={item} />,
};

export default function DimensionScreen() {
  const { dimension } = useLocalSearchParams<{ dimension: string }>();
  const user = useSessionStore((s) => s.user);
  if (!isDimension(dimension)) {
    return <EmptyState title="Unknown result type" description={String(dimension)} />;
  }
  const feature = DIMENSION_SPECS[dimension].feature;
  if (feature && !user) {
    return (
      <Screen>
        <Stack.Screen options={{ title: DIMENSION_SPECS[dimension].label }} />
        <SkeletonList rows={5} />
      </Screen>
    );
  }
  if (feature && !hasFeature(user, feature)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: DIMENSION_SPECS[dimension].label }} />
        <EmptyState
          title="Feature not enabled"
          description="Your account does not have access to this view."
        />
      </Screen>
    );
  }
  return <ProjectGate>{(project) => <DimensionList project={project} dimension={dimension} />}</ProjectGate>;
}

function DimensionList({ project, dimension }: { project: Project; dimension: Dimension }) {
  const params = useLocalSearchParams<{ q?: string; scanId?: string; targetId?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const spec = DIMENSION_SPECS[dimension];
  const scope: ResultScope = {
    projectId: project.id,
    scanId: params.scanId,
    targetId: params.targetId,
  };

  const list = useSearchQuery<Row>(
    ['results', dimension, scope, q],
    (offset: number) => FETCHERS[dimension](scope, q, offset),
  );
  const render = RENDERERS[dimension] as (item: Row, projectId: string) => ReactElement;

  return (
    <Screen>
      <Stack.Screen options={{ title: spec.label }} />
      <PagedList<Row>
        {...list}
        refetch={() => void list.refetch()}
        fetchNextPage={() => void list.fetchNextPage()}
        keyOf={(item) => String(item.id ?? item.ip)}
        renderItem={(item) => render(item, project.id)}
        header={
          <>
            <SearchBar value={q} onChange={setQ} placeholder={spec.placeholder} mono submitOnly />
            {list.queryError ? (
              <Text variant="caption" tone="destructive">
                {list.queryError}
              </Text>
            ) : list.data ? (
              <Text variant="caption" tone="muted">
                {formatCount(list.total)}
                {list.capped ? '+' : ''} {list.total === 1 ? spec.noun : `${spec.noun}s`}
                {params.scanId ? ' in this scan' : params.targetId ? ' on this target' : ' across the project'}
              </Text>
            ) : null}
          </>
        }
        emptyTitle={q ? `No ${spec.noun}s match` : `No ${spec.noun}s yet`}
        emptyDescription={q ? 'Try a broader query.' : 'Scans fill this list as they find results.'}
      />
    </Screen>
  );
}
