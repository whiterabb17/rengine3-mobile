import { filterToken } from '../query';
import { useQuery } from '@tanstack/react-query';
import { Copy, Eye, EyeOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { get, toApiError } from '@/api/client';
import { scopeQuery, type ResultScope } from '@/api/resources';
import { Badge, Button, Text, toast } from '@/components/ui';
import { useSensitiveScreen } from '@/hooks/useSensitiveScreen';
import { useFeature } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import { copySensitiveText } from '@/utils/clipboard';
import { maskSecret, scrubSecret } from '@/utils/secrets';
import type { Secret, SecretDetail as Detail } from '@/types/api';
import { CodeBlock, FilterChips, KV, Section } from './parts';

interface Props {
  item: Secret;
  scope: ResultScope;
  onFilter: (token: string) => void;
}

export function SecretDetail({ item, scope, onFilter }: Props) {
  useSensitiveScreen();
  const c = useColors();
  const holdsSecrets = useFeature('secrets');
  const [revealed, setRevealed] = useState(false);
  const query = useQuery({
    // The grant is part of the key so a change in access never serves a cached unmasked value.
    queryKey: ['detail', 'secret', scope.projectId, item.id, holdsSecrets],
    queryFn: () => get<Detail>(`/secrets/${encodeURIComponent(item.id)}${scopeQuery(scope)}`),
    // The server sends no-store; keep the value out of the in-memory cache as well.
    gcTime: 0,
    staleTime: 0,
  });
  const d = query.data ?? (item as Secret & Partial<Detail>);
  // Until the detail arrives it is unknown whether the server withheld the value.
  const withheld = query.data?.values_masked ?? false;
  const canReveal = !!query.data && !withheld;
  const showValue = canReveal && revealed;

  // A revealed value goes back behind the mask whenever the app leaves the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') setRevealed(false);
    });
    return () => sub.remove();
  }, []);

  const shownValue = showValue ? d.value : withheld ? d.value : maskSecret(d.value);
  const shownContext = showValue || withheld ? d.context : scrubSecret(d.context, d.value);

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
        <KV label="Subject" value={d.subject} />
        <KV label="State" value={d.state_label} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="mono" style={{ flex: 1 }} selectable={showValue}>
            {shownValue}
          </Text>
          {canReveal ? (
            <Button
              size="sm"
              variant="outline"
              title={showValue ? 'Hide' : 'Reveal'}
              icon={showValue ? <EyeOff size={14} color={c.foreground} /> : <Eye size={14} color={c.foreground} />}
              onPress={() => setRevealed((r) => !r)}
            />
          ) : null}
          {showValue ? (
            <Button
              size="sm"
              variant="ghost"
              accessibilityLabel="Copy value"
              icon={<Copy size={14} color={c.foreground} />}
              onPress={async () => {
                await copySensitiveText(d.value);
                toast.success('Copied. The clipboard clears in a minute.');
              }}
            />
          ) : null}
        </View>
        <KV label="Source" value={d.source_label} />
        <KV label="Sightings" value={d.sightings} />
        <KV label="Host" value={d.host} mono />
        <KV label="URL" value={d.url} mono />
        <KV label="Discovered" value={d.discovered_at} />
      </Section>
      {shownContext ? (
        <Section title="Context">
          <CodeBlock text={shownContext} label="Context" sensitive={showValue} />
        </Section>
      ) : null}
      {d.meta && Object.keys(d.meta).length ? (
        <Section title="Decoded">
          {Object.entries(d.meta)
            .filter(([, value]) => value !== null && value !== undefined && value !== '')
            .map(([key, value]) => (
              <KV key={key} label={key.replace(/_/g, ' ')} value={typeof value === 'string' || typeof value === 'number' ? value : JSON.stringify(value)} />
            ))}
        </Section>
      ) : null}
      {query.error ? (
        <Text variant="caption" tone="muted">
          Could not load the full record. {toApiError(query.error).message}
        </Text>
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
