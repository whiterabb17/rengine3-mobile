import { filterToken } from '../query';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, View } from 'react-native';
import { get } from '@/api/client';
import { scopeQuery, type ResultScope } from '@/api/resources';
import { Badge, Text } from '@/components/ui';
import type { Secret, SecretDetail as Detail } from '@/types/api';
import { CodeBlock, FilterChips, KV, Section } from './parts';

interface Props {
  item: Secret;
  scope: ResultScope;
  onFilter: (token: string) => void;
}

export function SecretDetail({ item, scope, onFilter }: Props) {
  const query = useQuery({
    queryKey: ['detail', 'secret', scope.projectId, item.id],
    queryFn: () => get<Detail>(`/secrets/${encodeURIComponent(item.id)}${scopeQuery(scope)}`),
  });
  const d = query.data ?? (item as Secret & Partial<Detail>);

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Badge label={d.state_label} tone="outline" />
        {d.is_new ? <Badge label="New" tone="info" /> : null}
        <Badge label={d.vendor} />
        {query.data?.values_masked ? <Badge label="Value withheld" tone="warning" /> : null}
      </View>
      <Section title="Secret">
        <KV label="Kind" value={d.kind_label} />
        <KV label="Group" value={d.group_label} />
        <KV label="Value" value={d.value} mono />
        <KV label="Source" value={d.source_label} />
        <KV label="Sightings" value={d.sightings} />
        <KV label="Host" value={d.host} mono />
        <KV label="URL" value={d.url} mono />
        <KV label="Discovered" value={d.discovered_at} />
      </Section>
      {d.context ? (
        <Section title="Context">
          <CodeBlock text={d.context} label="Context" />
        </Section>
      ) : null}
      <Section title="Where it was seen">
        {query.isLoading ? <ActivityIndicator /> : null}
        {query.data?.sightings_shown.map((s) => (
          <KV key={s.id} label={s.source_label || 'Seen'} value={s.url || s.host} mono />
        ))}
        {query.data?.sightings_truncated ? <Text variant="caption" tone="muted">More sightings exist than are shown.</Text> : null}
      </Section>
      <Section title="Narrow to">
        <FilterChips
          items={[
            { label: `vendor:${d.vendor}`, token: filterToken('vendor', String(d.vendor)) },
            { label: `host:${d.host}`, token: filterToken('host', String(d.host)) },
          ]}
          onFilter={onFilter}
        />
      </Section>
    </>
  );
}
