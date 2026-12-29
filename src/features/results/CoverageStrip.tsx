import { useState } from 'react';
import { View } from 'react-native';
import { Button, ListRow, Sheet, Text } from '@/components/ui';
import type { Dimension } from '@/config/surface';
import type { CoverageRow, SecretCoverage } from '@/types/api';
import { coverageSummary } from './coverage';

interface Props {
  dimension: Dimension;
  rows?: CoverageRow[];
  secrets?: SecretCoverage;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

export function CoverageStrip({ dimension, rows, secrets, loading, error, onRetry }: Props) {
  const [open, setOpen] = useState(false);
  const summary = coverageSummary(dimension, rows, secrets);
  if (loading) {
    return (
      <Text variant="caption" tone="muted">
        Loading coverage…
      </Text>
    );
  }
  if (error) {
    return (
      <View style={{ gap: 6 }}>
        <Text variant="caption" tone="destructive">
          Coverage could not be loaded.
        </Text>
        {onRetry ? <Button title="Retry coverage" size="sm" variant="outline" onPress={onRetry} /> : null}
      </View>
    );
  }
  if (!summary && !rows?.length && !secrets) return null;
  const skipped = (rows ?? []).filter((r) => r.status === 'skipped').length;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Text variant="caption" tone="muted">
          Coverage · {summary ?? (secrets && !secrets.ran ? 'Secret mining did not run.' : 'No coverage recorded.')}
          {skipped ? ` · ${skipped} skipped` : ''}
        </Text>
        <Button title="What ran" size="sm" variant="ghost" onPress={() => setOpen(true)} />
      </View>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Coverage">
        {dimension === 'secrets' && secrets ? (
          <>
            <Text>
              {secrets.documents_read}/{secrets.documents_total} responses read · {secrets.secrets} secrets ·{' '}
              {secrets.exposed} exposed
            </Text>
            {secrets.truncated ? <Text tone="muted">{secrets.truncated} truncated</Text> : null}
            {secrets.rows.map((row) => (
              <ListRow
                key={row.source}
                title={row.source_label || row.source}
                subtitle={`${row.status} · ${row.secrets} secrets${row.error ? ` · ${row.error}` : ''}`}
              />
            ))}
          </>
        ) : (
          (rows ?? []).map((row) => (
            <ListRow
              key={row.id}
              title={row.label || row.scanner || row.source || row.group || row.id}
              subtitle={[
                row.status,
                row.hosts_scanned != null || row.hosts_covered != null
                  ? `${row.hosts_scanned ?? row.hosts_covered}/${row.hosts_total ?? '—'} hosts`
                  : null,
                row.matched != null ? `${row.matched} matched` : null,
                row.urls_found != null ? `${row.urls_found} URLs` : null,
                row.templates_loaded != null ? `${row.templates_loaded} templates` : null,
                row.requests_sent != null ? `${row.requests_sent} requests` : null,
                row.echo_filtered ? `${row.echo_filtered} echoed matches filtered` : null,
                row.errors ? `${row.errors} errors` : null,
                row.capped ? row.cap_reason || 'capped' : null,
                row.error,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))
        )}
        {!rows?.length && dimension !== 'secrets' ? <Text tone="muted">No scanner coverage recorded.</Text> : null}
      </Sheet>
    </>
  );
}
