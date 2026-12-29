import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ExternalLink } from 'lucide-react-native';
import { intelApi, resultsApi, type ResultScope } from '@/api/resources';
import { VULN_STATE_LABELS } from '@/components/ResultRows';
import { Badge, Button, Card, ErrorState, SeverityBadge, SkeletonList, Text } from '@/components/ui';
import { exactToken } from '@/features/results/query';
import type { IntelSignal, Vulnerability } from '@/types/api';
import { formatDateTime, timeAgo } from '@/utils/format';
import { openExternalUrl } from '@/utils/links';

function signalTone(tone: string) {
  const t = tone.toLowerCase();
  if (/crit|danger|destruct|bad|red/.test(t)) return 'destructive' as const;
  if (/warn|amber|orange|high/.test(t)) return 'warning' as const;
  if (/success|good|green/.test(t)) return 'success' as const;
  if (/info|blue/.test(t)) return 'info' as const;
  return 'secondary' as const;
}

/** Every finding of the same check, rolled up into one issue. */
export function SameCheckTab({ finding, scope }: { finding: Vulnerability; scope: ResultScope }) {
  const scanId = scope.scanId || finding.scan_id;
  const scoped: ResultScope = { ...scope, scanId };
  const issue = useQuery({
    queryKey: ['finding', 'same-check', scope.projectId, scanId, finding.template_id, scope.filter],
    queryFn: () =>
      resultsApi.issues(scoped, {
        templates: [finding.template_id],
        include_info: true,
        include_suppressed: true,
        limit: 1,
        offset: 0,
      }),
  });
  if (issue.isLoading) return <SkeletonList rows={2} height={90} />;
  if (issue.error) return <ErrorState error={issue.error} onRetry={issue.refetch} />;
  const row = issue.data?.items[0];
  if (!row) return <Text tone="muted">No other findings of this check in scope.</Text>;

  return (
    <>
      <Card title={scanId ? 'This check in this scan' : 'This check across the project'}>
        <View style={styles.badges}>
          <SeverityBadge severity={row.severity} />
          <Badge label={row.scanner} tone="outline" />
          <Badge label={row.protocol} tone="outline" />
          {row.new_count ? <Badge label={`${row.new_count} new`} tone="info" /> : null}
          {row.proven ? <Badge label={`${row.proven} proven`} tone="destructive" /> : null}
          {row.corroborated ? <Badge label={`${row.corroborated} corroborated`} tone="warning" /> : null}
        </View>
        <View style={styles.facts}>
          <Fact label="Findings" value={row.findings} />
          <Fact label="Hosts" value={row.hosts} />
          <Fact label="Addresses" value={row.addresses} />
          <Fact label="Locations" value={row.locations} />
        </View>
        <Text variant="caption" tone="muted">
          First seen {formatDateTime(row.first_seen)} · last seen {timeAgo(row.last_seen)}
        </Text>
      </Card>

      {Object.keys(row.states).length ? (
        <Card title="Review state">
          <View style={styles.badges}>
            {Object.entries(row.states).map(([state, count]) => (
              <Badge key={state} label={`${VULN_STATE_LABELS[state] ?? state} ${count}`} tone="outline" />
            ))}
          </View>
        </Card>
      ) : null}

      {row.sample_hosts.length ? (
        <Card title="Hosts it fired on">
          {row.sample_hosts.map((h) => (
            <Text key={h} variant="mono" selectable>
              {h}
            </Text>
          ))}
          {row.hosts > row.sample_hosts.length ? (
            <Text variant="caption" tone="muted">
              and {row.hosts - row.sample_hosts.length} more
            </Text>
          ) : null}
        </Card>
      ) : null}

      <Button
        title="Open all findings of this check"
        variant="outline"
        onPress={() =>
          router.push({
            pathname: '/surface/[dimension]',
            params: {
              dimension: 'vulnerabilities',
              q: exactToken('template', finding.template_id),
              projectId: scope.projectId,
              ...(scanId ? { scanId } : {}),
            },
          })
        }
      />
    </>
  );
}

function SignalRow({ signal }: { signal: IntelSignal }) {
  return (
    <View style={styles.signal}>
      <Badge label={signal.label} tone={signalTone(signal.tone)} />
      <Text variant="caption" tone="muted">
        {signal.reason || signal.help}
      </Text>
    </View>
  );
}

/** Exploitation signals and CVE intelligence for one finding. */
export function IntelTab({ findingId }: { findingId: string }) {
  const intel = useQuery({
    queryKey: ['finding', 'intel', findingId],
    queryFn: () => intelApi.finding(findingId),
  });
  if (intel.isLoading) return <SkeletonList rows={2} height={90} />;
  if (intel.error) return <ErrorState error={intel.error} onRetry={intel.refetch} />;
  const data = intel.data;
  if (!data) return null;

  return (
    <>
      <Card title="Exploitability">
        <View style={styles.facts}>
          <Fact label="Score" value={data.exploit_score} />
          {data.stale ? <Badge label="Feeds out of date" tone="warning" /> : null}
        </View>
        {data.signals.length ? (
          data.signals.map((s) => <SignalRow key={s.kind} signal={s} />)
        ) : (
          <Text tone="muted">No exploitation signals for this finding.</Text>
        )}
      </Card>

      {data.cves.map((cve) => (
        <Card key={cve.cve} title={cve.cve}>
          <View style={styles.badges}>
            {cve.is_kev ? <Badge label="Known exploited" tone="destructive" /> : null}
            {cve.kev?.known_ransomware ? <Badge label="Ransomware" tone="destructive" /> : null}
            {cve.band_label ? <Badge label={cve.band_label} tone="outline" /> : null}
            {cve.patch_available ? <Badge label="Patch available" tone="success" /> : null}
          </View>
          <View style={styles.facts}>
            {cve.epss_score != null ? <Fact label="EPSS" value={`${(cve.epss_score * 100).toFixed(1)}%`} /> : null}
            {cve.epss_percentile != null ? (
              <Fact label="Percentile" value={`${(cve.epss_percentile * 100).toFixed(0)}%`} />
            ) : null}
            <Fact label="PoCs" value={cve.poc_count} />
          </View>
          {cve.kev ? (
            <Text variant="caption" tone="muted">
              {[
                cve.kev.date_added ? `Added ${cve.kev.date_added}` : null,
                cve.kev.due_date ? `due ${cve.kev.due_date}` : null,
                cve.kev.required_action,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
          {cve.description ? <Text>{cve.description}</Text> : null}
          {cve.pocs.slice(0, 5).map((p) => (
            <Button
              key={p.url}
              title={p.url.replace(/^https?:\/\//, '')}
              variant="ghost"
              size="sm"
              style={styles.link}
              icon={<ExternalLink size={14} />}
              onPress={() => void openExternalUrl(p.url)}
            />
          ))}
        </Card>
      ))}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' },
  fact: { gap: 2 },
  signal: { gap: 4, marginTop: 4 },
  link: { justifyContent: 'flex-start', alignSelf: 'stretch' },
});
