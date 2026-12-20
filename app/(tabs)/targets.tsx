import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { targetsApi } from '@/api/resources';
import { Fab } from '@/components/Fab';
import { PagedList } from '@/components/PagedList';
import { ProjectGate } from '@/components/ProjectGate';
import { Badge, ListRow, Screen, SearchBar, Text } from '@/components/ui';
import { usePagedQuery } from '@/hooks/usePagedQuery';
import { useFeature } from '@/store/useSessionStore';
import type { Project } from '@/types/api';
import { targetTypeLabel } from '@/utils/targets';

export default function TargetsTab() {
  return <ProjectGate>{(project) => <Targets project={project} />}</ProjectGate>;
}

function Targets({ project }: { project: Project }) {
  const [search, setSearch] = useState('');
  const canAdd = useFeature('targets');
  const list = usePagedQuery(['targets', project.slug, search], (page) =>
    targetsApi.list({ projectSlug: project.slug, search, page }),
  );

  return (
    <Screen>
      <PagedList
        {...list}
        refetch={() => void list.refetch()}
        fetchNextPage={() => void list.fetchNextPage()}
        keyOf={(t) => t.id}
        header={
          <>
            <SearchBar value={search} onChange={setSearch} placeholder="Search targets" />
            {list.total ? (
              <Text variant="caption" tone="muted">
                {list.total} targets
              </Text>
            ) : null}
          </>
        }
        emptyTitle={search ? 'No matching targets' : 'No targets yet'}
        emptyDescription={search ? undefined : 'Add a domain, IP, range, ASN or URL to start mapping it.'}
        renderItem={(t) => (
          <ListRow
            mono
            title={t.target_value}
            subtitle={t.display_name}
            meta={
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Badge label={targetTypeLabel(t.target_type)} tone="outline" />
                {t.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag.id} label={tag.name} />
                ))}
              </View>
            }
            onPress={() => router.push(`/target/${t.id}`)}
          />
        )}
      />
      {canAdd ? <Fab label="Add target" onPress={() => router.push('/target/new')} /> : null}
    </Screen>
  );
}
