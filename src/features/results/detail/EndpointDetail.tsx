import { filterToken } from '../query';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, View } from 'react-native';
import { get } from '@/api/client';
import type { ResultScope } from '@/api/resources';
import { toQuery } from '@/api/url';
import { Badge, Text } from '@/components/ui';
import { statusTone } from '@/components/ResultRows';
import type { EndpointDetail as Detail, EndpointRow } from '@/types/api';
import { CodeBlock, FilterChips, KV, Section } from './parts';

interface Props {
  item: EndpointRow;
  scope: ResultScope;
  onFilter: (token: string) => void;
}

export function EndpointDetail({ item, scope, onFilter }: Props) {
  const query = useQuery({
    queryKey: ['detail', 'endpoint', scope.projectId, item.id],
    queryFn: () => get<Detail>(`/endpoints/${encodeURIComponent(item.id)}${toQuery({ scan_id: item.scan_id })}`),
  });
  const d = query.data ?? (item as Partial<Detail> & EndpointRow);

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {d.status_code ? <Badge label={String(d.status_code)} tone={statusTone(d.status_code)} /> : null}
        {d.methods.map((m) => (
          <Badge key={m} label={m} tone="outline" />
        ))}
        {!d.is_probed ? <Badge label="Not probed" tone="outline" /> : null}
      </View>
      <CodeBlock text={d.url} label="URL" />

      <Section title="Request">
        <KV label="Host" value={d.host} mono />
        <KV label="Path" value={d.path} mono />
        <KV label="Scheme" value={d.scheme} />
        <KV label="Port" value={d.port} />
        <KV label="Found on" value={d.found_on} mono />
      </Section>

      <Section title="Response">
        <KV label="Content type" value={d.content_type} />
        <KV label="Length" value={d.content_length} />
        <KV label="Title" value={d.title} />
        <KV label="Redirect" value={d.redirect_location} mono />
        <KV label="Siblings" value={d.siblings} />
      </Section>

      <Section title="Parameters">
        <FilterChips items={d.params.map((p) => ({ label: p, token: filterToken('param', String(p)) }))} onFilter={onFilter} />
        {!d.params.length ? <Text tone="muted">No parameters seen.</Text> : null}
      </Section>

      <Section title="Discovered by">
        <KV label="Primary" value={d.primary_source} />
        <FilterChips
          items={(d.sources ?? []).map((s) => ({ label: s, token: filterToken('source', String(s)) }))}
          onFilter={onFilter}
        />
      </Section>

      {query.isLoading ? <ActivityIndicator /> : null}
      {d.evidence?.length ? (
        <Section title="Evidence">
          <CodeBlock text={JSON.stringify(d.evidence, null, 2)} label="Evidence" max={2500} />
        </Section>
      ) : null}
    </>
  );
}
