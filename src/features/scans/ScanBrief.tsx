import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { compareApi, enginesApi, resultsApi, scansApi } from '@/api/resources';
import { Button, Chip, ErrorState, ListRow, SeverityBadge, SkeletonList, Tabs, Text, toast } from '@/components/ui';
import { useFindingNav } from '@/features/results/findingNav';
import { VULN_STATE_LABELS } from '@/components/ResultRows';
import type { Project, Scan, ScanComparison, Vulnerability } from '@/types/api';
import { formatCount, formatDateTime, formatDuration, titleCase } from '@/utils/format';
import { isComparable, scanHasFinished } from '@/features/compare/query';
import { useFeature } from '@/store/useSessionStore';

const TABS = [
  { key: 'findings', label: 'Findings' },
  { key: 'changes', label: 'Changes' },
  { key: 'coverage', label: 'Coverage' },
  { key: 'engine', label: 'Engine' },
] as const;

export function ScanBrief({ scan, project }: { scan: Scan; project: Project }) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('findings');
  return (
    <View style={{ gap: 8 }}>
      <Tabs items={[...TABS]} value={tab} onChange={setTab} />
      {tab === 'findings' ? <BriefFindings scan={scan} project={project} /> : null}
      {tab === 'changes' ? <BriefChanges scan={scan} project={project} /> : null}
      {tab === 'coverage' ? <BriefCoverage scan={scan} project={project} /> : null}
      {tab === 'engine' ? <BriefEngine scan={scan} /> : null}
    </View>
  );
}

function BriefFindings({ scan, project }: { scan: Scan; project: Project }) {
  const canTriage = useFeature('triage');
  const [showMedium, setShowMedium] = useState(false);
  const severities = showMedium ? ['critical', 'high', 'medium'] : ['critical', 'high'];
  const findings = useQuery({
    queryKey: ['scan-brief-findings', project.id, scan.id, severities],
    queryFn: () =>
      resultsApi.searchVulnerabilities(
        { projectId: project.id, scanId: scan.id },
        {
          severities,
          states: [],
          include_info: false,
          include_suppressed: false,
          sort: 'severity',
          order: 'asc',
          limit: 60,
          offset: 0,
        },
      ),
    enabled: !!scan.findings?.covered,
  });
  if (!scan.findings?.covered) return <Text tone="muted">This run did not cover vulnerability checks.</Text>;
  if (findings.isLoading) return <SkeletonList rows={3} />;
  if (findings.error) return <ErrorState error={findings.error} onRetry={findings.refetch} />;
  const items = findings.data?.items ?? [];
  const total = findings.data?.total ?? items.length;
  return (
    <View style={{ gap: 6 }}>
      <Chip label="Include medium" selected={showMedium} onPress={() => setShowMedium((v) => !v)} />
      <Text variant="caption" tone="muted">
        {formatCount(total)} open findings
      </Text>
      {!items.length ? <Text tone="muted">No open {severities.join(', ')} findings.</Text> : null}
      {items.map((item) => (
        <ListRow
          key={item.id}
          title={item.template_name}
          subtitle={[item.host, item.url].filter(Boolean).join(' · ')}
          meta={<SeverityBadge severity={item.severity} />}
          onPress={() => {
            useFindingNav.getState().setEntries(items.map((row) => ({ id: row.id, scanId: row.scan_id || scan.id })));
            router.push({ pathname: '/finding/[id]', params: { id: item.id, scanId: item.scan_id || scan.id, projectId: project.id } });
          }}
        />
      ))}
      {canTriage
        ? items.slice(0, 8).map((item) => (
            <BriefTriage key={`triage-${item.id}`} item={item} projectId={project.id} scanId={scan.id} onDone={() => void findings.refetch()} />
          ))
        : null}
      {total > items.length ? (
        <Button
          title={`Open all ${formatCount(total)} in results`}
          size="sm"
          variant="outline"
          onPress={() =>
            router.push({
              pathname: '/surface/[dimension]',
              params: {
                dimension: 'vulnerabilities',
                scanId: scan.id,
                projectId: project.id,
                q: severities.map((s) => `severity:${s}`).join(' or '),
              },
            })
          }
        />
      ) : null}
    </View>
  );
}

function BriefTriage({
  item,
  projectId,
  scanId,
  onDone,
}: {
  item: Vulnerability;
  projectId: string;
  scanId: string;
  onDone: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {(['confirmed', 'false_positive', 'accepted'] as const).map((state) => (
        <Button
          key={state}
          title={VULN_STATE_LABELS[state] ?? state}
          size="sm"
          variant="outline"
          onPress={() =>
            void resultsApi
              .triage({ projectId, scanId }, item.fingerprint, state)
              .then(() => {
                toast.success(`${VULN_STATE_LABELS[state]}: ${item.template_name}`);
                onDone();
              })
              .catch((e) => toast.error(e))
          }
        />
      ))}
    </View>
  );
}

function BriefChanges({ scan, project }: { scan: Scan; project: Project }) {
  const [baseline, setBaseline] = useState<string | null>(null);
  const comparison = useQuery({
    queryKey: ['scan-brief-compare', project.id, scan.id, baseline],
    queryFn: () => compareApi.summary({ project_id: project.id, current: scan.id, baseline: baseline ?? undefined }),
    enabled: !scan.is_first_scan && scanHasFinished(scan),
  });
  if (scan.is_first_scan) return <Text tone="muted">First run.</Text>;
  if (!scanHasFinished(scan)) return <Text tone="muted">Changes appear after the run finishes.</Text>;
  if (comparison.isLoading) return <SkeletonList rows={3} />;
  if (comparison.error) return <ErrorState error={comparison.error} onRetry={comparison.refetch} />;
  const data = comparison.data as ScanComparison | undefined;
  if (!data) return null;
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{data.headline || 'Compared with the previous run'}</Text>
      <Text variant="caption" tone="muted">
        Against {data.baseline.engine_name}
        {data.baseline.started_at ? ` · ${formatDateTime(data.baseline.started_at)}` : ''}
        {data.baseline.status ? ` · ${titleCase(data.baseline.status)}` : ''}
      </Text>
      <Text variant="caption" tone={isComparable(data.comparability) ? 'muted' : 'warning'}>
        {isComparable(data.comparability) ? 'Comparable' : titleCase(data.comparability.replace(/_/g, ' '))}
      </Text>
      {data.suggestion && !baseline ? (
        <Button
          title={`Compare with ${data.suggestion.engine_name}${data.suggestion.started_at ? ` · ${formatDateTime(data.suggestion.started_at)}` : ''}`}
          size="sm"
          variant="outline"
          onPress={() => setBaseline(data.suggestion?.scan_id ?? null)}
        />
      ) : null}
      {data.run_diff.filter((d) => d.material).map((d) => (
        <Text key={d.key} variant="caption">
          {d.label}: {d.baseline ?? 'none'} → {d.current ?? 'none'}
        </Text>
      ))}
      {data.dimensions.map((delta) => {
        const both = delta.verdict.covered_baseline && delta.verdict.covered_current;
        return (
          <Text key={delta.dimension} variant="caption">
            {delta.label}:{' '}
            {both
              ? `${delta.appeared} new · ${delta.changed} changed · ${delta.disappeared} gone${
                  delta.unconfirmed ? ` · ${delta.unconfirmed} unconfirmed` : ''
                } · ${delta.total_current} now`
              : delta.verdict.note || 'Not scanned on both runs'}
          </Text>
        );
      })}
      <Button
        title="Open compare"
        size="sm"
        variant="outline"
        onPress={() =>
          router.push({
            pathname: '/scan/compare',
            params: { current: scan.id, projectId: project.id, ...(baseline ? { baseline } : {}) },
          })
        }
      />
    </View>
  );
}

function BriefCoverage({ scan, project }: { scan: Scan; project: Project }) {
  const activities = useQuery({
    queryKey: ['scan-brief-stages', project.id, scan.id],
    queryFn: () => scansApi.activities(scan.id, project.id),
  });
  if (activities.isLoading) return <SkeletonList rows={4} />;
  if (activities.error) return <ErrorState error={activities.error} onRetry={activities.refetch} />;
  const all = activities.data ?? [];
  const rows = all.filter((row) => row.status !== 'skipped' || row.error);
  const skipped = all.filter((row) => row.status === 'skipped' && !row.error).length;
  const short = rows.filter((row) => row.status === 'partial' || row.status === 'failed').length;
  const completed = rows.filter((row) => row.status === 'success').length;
  if (!all.length) return <Text tone="muted">No stages recorded.</Text>;
  if (!rows.length) return <Text tone="muted">No stage has started.</Text>;
  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" tone="muted">
        {completed} completed
        {short ? ` · ${short} partial or failed` : ''}
        {skipped ? ` · ${skipped} skipped` : ''}
      </Text>
      {rows.map((row) => {
        const note =
          row.error ??
          (row.status === 'partial' || row.status === 'failed'
            ? ((row.result?.reason as string | undefined) ?? null)
            : null);
        return (
          <Text key={row.id} variant="caption">
            {row.title} · {row.status === 'success' && row.duration_seconds != null ? formatDuration(row.duration_seconds) : titleCase(row.status)}
            {note ? ` · ${note}` : ''}
          </Text>
        );
      })}
    </View>
  );
}

function BriefEngine({ scan }: { scan: Scan }) {
  const catalog = useQuery({
    queryKey: ['engine-catalog'],
    queryFn: enginesApi.catalog,
    staleTime: 10 * 60_000,
  });
  const cfg = scan.execution_config;
  const type = cfg?.target_type;
  const planned = (catalog.data?.stages ?? []).filter(
    (stage) => (!type || stage.applies_to.includes(type)) && (cfg?.stages?.[stage.name]?.enabled ?? true) !== false,
  );
  const exclusions =
    (cfg?.excluded_subdomains?.length ?? 0) + (cfg?.excluded_paths?.length ?? 0) + (cfg?.excluded_ips?.length ?? 0);
  const check = [...(scan.source_ip?.checks ?? [])].reverse().find((c) => c.ipv4 || c.ipv6);
  const facts: [string, string][] = [
    ['Scope', scan.scope === 'focused' ? `Focused · ${scan.seed_count ?? 0} assets` : 'Full'],
    ['Context', scan.context_name ?? 'No context'],
    ['Authentication', scan.auth_summary || 'None'],
    ['Protocol', cfg?.http_protocol || 'Default'],
    ['Exclusions', exclusions ? `${exclusions} rules` : 'None'],
    ['Rate ceiling', cfg?.global_rate_limit_ceiling ? `${cfg.global_rate_limit_ceiling} req/s` : 'None'],
    ['Schedule', scan.schedule_type || 'Manual'],
    ['Started', scan.started_at ? formatDateTime(scan.started_at) : 'Not started'],
    ['Duration', formatDuration(scan.duration_seconds)],
    ['Source IP', check?.ipv4 || check?.ipv6 || (scan.source_ip?.state === 'off' ? 'Off' : 'Not measured')],
  ];
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">
        {scan.engine_name}
        {cfg?.intensity ? ` · ${titleCase(cfg.intensity)}` : ''}
        {planned.length ? ` · ${planned.length} stages` : ''}
      </Text>
      {facts.map(([label, value]) => (
        <Text key={label} variant="caption">
          {label}: {value}
        </Text>
      ))}
      {planned.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {planned.map((stage) => (
            <Chip key={stage.name} label={stage.title} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
