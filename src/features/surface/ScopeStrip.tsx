import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, ListRow, Sheet, Text } from '@/components/ui';
import { useFeature } from '@/store/useSessionStore';
import type { SurfaceCoverage } from '@/types/api';
import { LIVE_SCAN_STATUSES } from '@/types/api';
import { timeAgo } from '@/utils/format';

export function ScopeStrip({
  coverage,
  onScanUncovered,
}: {
  coverage: SurfaceCoverage;
  onScanUncovered?: (targetIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const canScan = useFeature('scans');
  const covered = coverage.covered ?? [];
  const uncovered = coverage.uncovered ?? [];
  const stale = covered.filter((row) => row.stale);
  const live = covered.filter((row) => row.scan_status && LIVE_SCAN_STATUSES.includes(row.scan_status));
  const summary = !covered.length
    ? 'Not scanned'
    : [
        `${covered.length} of ${coverage.targets_total} ${coverage.targets_total === 1 ? 'target' : 'targets'} scanned`,
        coverage.observed_from ? `oldest ${timeAgo(coverage.observed_from)}` : null,
        live.length ? `${live.length} running` : null,
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" tone={uncovered.length ? 'muted' : 'muted'}>
        {summary}
      </Text>
      {stale.length ? (
        <Text variant="caption" tone="muted">
          {stale.length} {stale.length === 1 ? 'target' : 'targets'} last scanned over a month ago
        </Text>
      ) : null}
      {covered.length || uncovered.length ? (
        <Button title="Coverage" size="sm" variant="ghost" onPress={() => setOpen(true)} />
      ) : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title="Coverage">
        {covered.map((row) => (
          <ListRow
            key={row.target_id}
            title={row.target_value}
            subtitle={[row.scan_status, row.observed_at ? timeAgo(row.observed_at) : null].filter(Boolean).join(' · ')}
            meta={row.stale ? <Badge label="Stale" tone="warning" /> : undefined}
            onPress={() => {
              setOpen(false);
              router.push(`/target/${row.target_id}`);
            }}
          />
        ))}
        {uncovered.length ? (
          <Text variant="caption" tone="muted">
            {uncovered.length} not scanned for {coverage.noun_plural}
          </Text>
        ) : null}
        {uncovered.map((row) => (
          <ListRow
            key={row.target_id}
            title={row.target_value}
            onPress={() => {
              setOpen(false);
              router.push(`/target/${row.target_id}`);
            }}
          />
        ))}
        {uncovered.length && canScan && onScanUncovered ? (
          <Button
            title={`Scan ${uncovered.length} ${uncovered.length === 1 ? 'target' : 'targets'}`}
            variant="outline"
            onPress={() => {
              setOpen(false);
              onScanUncovered(uncovered.map((row) => row.target_id));
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}
