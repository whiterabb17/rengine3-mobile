import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { compareApi, dimensionApi, targetsApi } from '@/api/resources';
import { Button, Card, ErrorState, ListRow, SearchBar, Sheet, SkeletonList, StatCard, Text } from '@/components/ui';
import type { Dimension } from '@/config/surface';
import { LIVE_SCAN_STATUSES, type Project, type Scan, type ScanExposure, type ScanStructure, type ScanVulnerabilitiesOverview, type SubdomainInsights } from '@/types/api';
import { formatCount, formatDuration } from '@/utils/format';
import { scanHasFinished } from '@/features/compare/query';
import { exactToken, filterToken } from '@/features/results/query';
import { hygieneLabel, originTitle, postureLabel } from './check-labels';

const CLUSTER_FILTER: Record<string, (value: string) => string> = {
  ip: (value) => filterToken('ip', value),
  cname: (value) => filterToken('cname', value),
  cert: (value) => exactToken('cert.cn', value),
  favicon: (value) => filterToken('favicon', value),
};

const STATUS_FILTER: Record<string, string> = {
  live: 'status:2xx',
  redirect: 'status:3xx',
  auth: 'status:401 or status:403',
  error: '(status:4xx or status:5xx) and not status:401 and not status:403',
  none: 'status:none',
};

const CERT_FILTER: Record<string, string> = {
  expired: 'cert:expired',
  week: 'cert.expires:<7d and not cert:expired',
  month: 'cert.expires:<30d and not cert.expires:<7d',
  quarter: 'cert.expires:<90d and not cert.expires:<30d',
  later: 'cert.expires:>=90d',
};

const DNS_FILTER: Record<string, string> = {
  resolved: 'is:resolved',
  cname: 'cname:. and not is:resolved',
  unresolved: 'not is:resolved and not cname:.',
};

interface Props {
  scan: Scan;
  project: Project;
  onOpen: (dimension: Dimension, query?: string) => void;
}

function severityText(overview: ScanVulnerabilitiesOverview | undefined): string {
  if (!overview?.by_severity) return '';
  if (Array.isArray(overview.by_severity)) {
    return overview.by_severity.map((row) => `${row.count} ${row.severity}`).join(' · ');
  }
  return Object.entries(overview.by_severity)
    .map(([k, v]) => `${v} ${k}`)
    .join(' · ');
}

function surfaceValue(insights: SubdomainInsights | undefined, key: string, fallback: number): number {
  return insights?.surface?.find((s) => s.key === key)?.value ?? fallback;
}

const LIVE_OVERVIEW_MS = 12_000;

export function ScanOverview({ scan, project, onOpen }: Props) {
  const scope = { projectId: project.id, scanId: scan.id };
  const liveRefresh = LIVE_SCAN_STATUSES.includes(scan.status) ? LIVE_OVERVIEW_MS : false;
  const [techOpen, setTechOpen] = useState(false);
  const [techQuery, setTechQuery] = useState('');
  const techList = useQuery({
    queryKey: ['scan-tech', scan.id, project.id, techQuery],
    queryFn: () => dimensionApi.tech(scope, techQuery, 200),
    enabled: techOpen,
    refetchInterval: liveRefresh,
  });
  const insights = useQuery({
    queryKey: ['scan-insights', scan.id, project.id],
    queryFn: () => dimensionApi.insights(scope),
    refetchInterval: liveRefresh,
  });
  const vulnOverview = useQuery({
    queryKey: ['scan-vuln-overview', scan.id, project.id],
    queryFn: () => dimensionApi.vulnOverview(scope),
    refetchInterval: liveRefresh,
  });
  const structure = useQuery({
    queryKey: ['scan-structure', scan.id, project.id],
    queryFn: () => dimensionApi.structure(scope),
    refetchInterval: liveRefresh,
  });
  const exposure = useQuery({
    queryKey: ['scan-exposure', scan.id, project.id],
    queryFn: () => dimensionApi.exposure(scope),
    refetchInterval: liveRefresh,
  });
  const hosting = useQuery({
    queryKey: ['scan-hosting', scan.id, project.id],
    queryFn: () => dimensionApi.hosting(scope),
    refetchInterval: liveRefresh,
  });
  const hygiene = useQuery({
    queryKey: ['scan-hygiene', scan.id, project.id],
    queryFn: () => dimensionApi.hygiene(scope),
    refetchInterval: liveRefresh,
  });
  const posture = useQuery({
    queryKey: ['scan-posture', scan.id, project.id],
    queryFn: () => dimensionApi.domainPosture(scope),
    refetchInterval: liveRefresh,
  });
  const origins = useQuery({
    queryKey: ['scan-origins', scan.id, project.id],
    queryFn: () => dimensionApi.origins(scope),
    refetchInterval: liveRefresh,
  });
  const previousRun = useQuery({
    queryKey: ['scan-previous', project.id, scan.id],
    queryFn: () => compareApi.summary({ project_id: project.id, current: scan.id }),
    enabled: scanHasFinished(scan) && !scan.is_first_scan,
    retry: false,
  });
  const estate = useQuery({
    queryKey: ['scan-estate', scan.target_id, project.id, scan.id],
    queryFn: () => targetsApi.estate(scan.target_id, project.id, scan.id),
  });
  const lookalikes = useQuery({
    queryKey: ['scan-lookalikes', project.id, scan.id],
    queryFn: () => targetsApi.lookalikes(project.id, scan.id),
  });
  const previous = previousRun.data?.baseline;

  const loading =
    insights.isLoading ||
    vulnOverview.isLoading ||
    structure.isLoading ||
    exposure.isLoading ||
    hosting.isLoading ||
    hygiene.isLoading ||
    posture.isLoading ||
    origins.isLoading;
  if (loading) return <SkeletonList rows={6} height={72} />;

  const failed = [insights, vulnOverview, structure, exposure, hosting, hygiene, posture, origins].find(
    (q) => q.error && !q.data,
  );
  if (failed?.error) {
    return (
      <ErrorState
        error={failed.error}
        onRetry={() => {
          void insights.refetch();
          void vulnOverview.refetch();
          void structure.refetch();
          void exposure.refetch();
          void hosting.refetch();
          void hygiene.refetch();
          void posture.refetch();
          void origins.refetch();
        }}
      />
    );
  }

  const host = insights.data;
  const vulns = vulnOverview.data;
  const struct = structure.data as ScanStructure | undefined;
  const exp = exposure.data as ScanExposure | undefined;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <StatCard
          label="Live hosts"
          value={surfaceValue(host, 'live', scan.http_assets_found)}
          onPress={() => onOpen('web_assets', 'is:live')}
        />
        <StatCard
          label="Hosts"
          value={surfaceValue(host, 'subdomains', scan.subdomains_found)}
          onPress={() => onOpen('web_assets')}
        />
        <StatCard
          label="Findings"
          value={vulns?.total ?? scan.vulnerabilities_found}
          onPress={() => onOpen('vulnerabilities', vulns?.headline_query)}
        />
        <StatCard
          label="Endpoints"
          value={struct?.endpoints ?? scan.endpoints_found}
          onPress={() => onOpen('endpoints')}
        />
      </View>

      <Card title="This run">
        <Text>
          {formatDuration(scan.duration_seconds)}
          {previous?.duration_seconds != null ? ` · previous ${formatDuration(previous.duration_seconds)}` : ''}
        </Text>
        {previous ? (
          <Text variant="caption" tone="muted">
            Previous run found {formatCount(previous.counts?.web_assets ?? previous.counts?.http_assets ?? 0)} web assets and {formatCount(previous.counts?.vulnerabilities ?? 0)} findings
          </Text>
        ) : (
          <Text variant="caption" tone="muted">
            {scan.is_first_scan ? 'First run of this target.' : 'No earlier completed run to compare.'}
          </Text>
        )}
      </Card>

      {estate.error ? (
        <Card title="Untracked domains">
          <ErrorState error={estate.error} onRetry={estate.refetch} />
        </Card>
      ) : (estate.data?.counts.untracked ?? 0) > 0 ? (
        <Card title="Untracked domains">
          <Text variant="caption" tone="muted">
            {formatCount(estate.data?.counts.untracked ?? 0)} related domains not yet added as targets
          </Text>
          {(estate.data?.domains ?? [])
            .filter((domain) => !domain.target_id && domain.state === 'open')
            .sort((a, b) => b.strength - a.strength)
            .map((domain) => (
              <ListRow
                key={domain.domain}
                title={domain.domain}
                subtitle={[
                  `strength ${domain.strength}`,
                  domain.dossier?.takeover_provider,
                  domain.dossier?.registrar,
                  domain.signals.map((signal) => signal.label).join(', ') || null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
          {(estate.data?.providers ?? []).map((provider) => (
            <ListRow
              key={`${provider.kind}-${provider.name}`}
              title={provider.name}
              subtitle={`${provider.kind} · ${formatCount(provider.count)}${provider.detail ? ` · ${provider.detail}` : ''}`}
              onPress={() => provider.query && onOpen('web_assets', provider.query)}
            />
          ))}
          {(estate.data?.neighbours ?? []).map((row) => (
            <ListRow
              key={row.host}
              title={row.host}
              subtitle={[row.subject, `${row.names} names`, row.provider].filter(Boolean).join(' · ')}
            />
          ))}
        </Card>
      ) : null}

      {lookalikes.error ? (
        <Card title="Lookalike domains">
          <ErrorState error={lookalikes.error} onRetry={lookalikes.refetch} />
        </Card>
      ) : (lookalikes.data?.registered ?? 0) > 0 ? (
        <Card title="Lookalike domains">
          <Text variant="caption" tone="muted">
            {formatCount(lookalikes.data?.registered ?? 0)} registered
            {lookalikes.data?.permutations != null ? ` · ${formatCount(lookalikes.data.permutations)} permutations` : ''}
            {lookalikes.data?.apex ? ` · ${lookalikes.data.apex}` : ''}
          </Text>
          {(lookalikes.data?.rows ?? [])
            .filter((row) => row.state === 'open' && row.verdict !== 'linked')
            .map((row) => (
              <ListRow
                key={row.id}
                title={row.display || row.domain}
                subtitle={[
                  row.verdict.replace(/_/g, ' '),
                  row.technique,
                  row.http_status != null ? `HTTP ${row.http_status}` : null,
                  row.title,
                  row.similarity != null ? `${row.similarity}% similar` : null,
                  row.registrar,
                  row.parked ? 'parked' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
        </Card>
      ) : lookalikes.data && !lookalikes.data.covered ? (
        <Card title="Lookalike domains">
          <Text tone="muted">Lookalike checks were not covered for this scan.</Text>
        </Card>
      ) : null}

      {(host?.attention ?? []).length ? (
        <Card title="Needs attention">
          {(host?.attention ?? []).map((item) => (
            <ListRow
              key={item.key}
              title={item.label}
              subtitle={`${formatCount(item.count)} · ${item.tone}`}
              onPress={() => onOpen('web_assets', item.filter)}
            />
          ))}
        </Card>
      ) : (
        <Card title="Needs attention">
          <Text tone="muted">No attention items for this scan.</Text>
        </Card>
      )}

      {(host?.clusters ?? []).length ? (
        <Card title="Clusters">
          {(host?.clusters ?? []).map((cluster) => (
            <ListRow
              key={`${cluster.kind}-${cluster.value}`}
              title={`${cluster.kind} · ${cluster.value}`}
              subtitle={`${cluster.reason} · ${formatCount(cluster.count)}`}
              onPress={() => {
                const filter = CLUSTER_FILTER[cluster.kind]?.(cluster.value);
                if (filter) onOpen('web_assets', filter);
              }}
            />
          ))}
        </Card>
      ) : null}

      <Card title="Hosts">
        {(host?.surface ?? []).map((stat) => (
          <ListRow
            key={stat.key}
            title={stat.label}
            subtitle={formatCount(stat.value)}
            onPress={() => onOpen('web_assets', stat.filter || undefined)}
          />
        ))}
        {host?.single_source ? (
          <Text variant="caption" tone="muted">
            {formatCount(host.single_source)} hosts found by one source
          </Text>
        ) : null}
        {(host?.sources ?? [])
          .filter((row) => row.name !== 'target')
          .map((row) => (
            <ListRow
              key={row.name}
              title={row.name}
              subtitle={formatCount(row.count)}
              onPress={() => onOpen('web_assets', filterToken('source', row.name))}
            />
          ))}
        {(host?.status_reframe ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={formatCount(row.count)}
            onPress={() => onOpen('web_assets', STATUS_FILTER[row.key])}
          />
        ))}
        {(host?.resolution ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={formatCount(row.count)}
            onPress={() => onOpen('web_assets', DNS_FILTER[row.key])}
          />
        ))}
        {(host?.cert_buckets ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={`Certificate ${row.label}`}
            subtitle={formatCount(row.count)}
            onPress={() => onOpen('web_assets', CERT_FILTER[row.key])}
          />
        ))}
        {(host?.top_tech ?? []).map((row) => (
          <ListRow
            key={row.name}
            title={row.name}
            subtitle={formatCount(row.count)}
            onPress={() => onOpen('web_assets', filterToken('tech', row.name))}
          />
        ))}
        {(host?.tech_total ?? 0) > (host?.top_tech?.length ?? 0) ? (
          <Button title={`View all ${formatCount(host?.tech_total ?? 0)} technologies`} variant="outline" onPress={() => setTechOpen(true)} />
        ) : null}
        {(host?.geography ?? []).map((row) => (
          <ListRow
            key={row.name}
            title={row.name}
            subtitle={formatCount(row.count)}
            onPress={() => onOpen('ips', filterToken('country', row.name.toUpperCase()))}
          />
        ))}
      </Card>

      <Sheet visible={techOpen} onClose={() => setTechOpen(false)} title="Technology stack">
        <SearchBar value={techQuery} onChange={setTechQuery} placeholder="Find a technology" />
        {techList.isLoading ? <SkeletonList rows={4} /> : null}
        {techList.error ? <ErrorState error={techList.error} onRetry={techList.refetch} /> : null}
        {(techList.data ?? []).map((row) => (
          <ListRow
            key={row.value}
            title={row.label || row.value}
            subtitle={formatCount(row.count)}
            onPress={() => {
              setTechOpen(false);
              onOpen('web_assets', filterToken('tech', row.value));
            }}
          />
        ))}
        {techList.data && !techList.data.length ? <Text tone="muted">No technologies match.</Text> : null}
      </Sheet>

      <Card title="Vulnerabilities">
        {!vulns?.ran ? (
          <Text tone="muted">Vulnerability scanning did not run for this scan.</Text>
        ) : (
          <>
            <Text>
              {formatCount(vulns.total ?? 0)} findings
              {vulns.headline ? ` · ${vulns.headline}` : ''}
            </Text>
            {vulns.headline_detail ? <Text tone="muted">{vulns.headline_detail}</Text> : null}
            <Text variant="caption" tone="muted">
              {[
                severityText(vulns),
                vulns.issues != null ? `${vulns.issues} issues` : null,
                vulns.actionable != null ? `${vulns.actionable} actionable` : null,
                vulns.kev_count != null ? `${vulns.kev_count} KEV` : null,
                vulns.proven_count != null ? `${vulns.proven_count} proven` : null,
                vulns.new_count != null ? `${vulns.new_count} new` : null,
                vulns.affected_hosts != null ? `${vulns.affected_hosts}/${vulns.scanned_hosts ?? '—'} hosts affected` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {(vulns.top_findings ?? []).map((row) => (
              <ListRow
                key={row.id}
                title={row.name}
                subtitle={`${row.severity}${row.host ? ` · ${row.host}` : ''} · ${row.host_count} hosts${row.is_kev ? ' · KEV' : ''}`}
                onPress={() => onOpen('vulnerabilities', filterToken('template', row.template_id))}
              />
            ))}
            {(vulns.top_hosts ?? []).map((row) => (
              <ListRow
                key={row.host}
                title={row.host}
                subtitle={`${row.total} findings · worst ${row.worst}`}
                onPress={() => onOpen('vulnerabilities', row.query)}
              />
            ))}
          </>
        )}
      </Card>

      <Card title="Structure">
        <Text>
          {formatCount(struct?.endpoints ?? scan.endpoints_found)} endpoints on {formatCount(struct?.hosts ?? 0)} hosts
          {struct?.probed != null ? ` · ${formatCount(struct.probed)} probed` : ''}
        </Text>
        {struct?.headline ? <Text tone="muted">{struct.headline}</Text> : null}
        <Text variant="caption" tone="muted">
          {[
            struct?.directories != null ? `${struct.directories} directories` : null,
            struct?.max_depth != null ? `depth ${struct.max_depth}` : null,
            struct?.with_params != null ? `${struct.with_params} with parameters` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {(struct?.findings ?? []).map((row) => (
          <ListRow
            key={row.kind}
            title={row.label}
            subtitle={`${row.detail} · ${row.count}`}
            onPress={() => onOpen('endpoints', row.query)}
          />
        ))}
        {(struct?.interest ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={`${row.count} endpoints · ${row.hosts} hosts${row.detail ? ` · ${row.detail}` : ''}`}
            onPress={() => onOpen('endpoints', row.query)}
          />
        ))}
        {(struct?.by_class ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={`${row.count} · ${row.hosts} hosts`}
            onPress={() => onOpen('endpoints', row.query)}
          />
        ))}
        {(struct?.by_source ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={`${row.count} · ${row.hosts} hosts`}
            onPress={() => onOpen('endpoints', row.query)}
          />
        ))}
        {(struct?.shared_paths ?? []).map((row) => (
          <ListRow
            key={row.path}
            title={row.path}
            subtitle={`${row.hosts} hosts · ${row.endpoints} endpoints`}
            mono
            onPress={() => onOpen('endpoints', row.query)}
          />
        ))}
      </Card>

      <Card title="Exposure">
        <Text>
          {formatCount(exp?.services ?? scan.open_ports_found)} services · {formatCount(exp?.addresses ?? scan.ips_found)} addresses ·{' '}
          {formatCount(exp?.sensitive ?? 0)} sensitive
        </Text>
        <Text variant="caption" tone="muted">
          {[
            exp?.web_services != null ? `${exp.web_services} web` : null,
            exp?.non_web_services != null ? `${exp.non_web_services} non-web` : null,
            exp?.answering_http != null ? `${exp.answering_http} answering HTTP` : null,
            exp?.named != null ? `${exp.named} named` : null,
            exp?.passive_only != null ? `${exp.passive_only} passive only` : null,
            exp?.nonstandard_web != null ? `${exp.nonstandard_web} nonstandard web` : null,
            exp?.scanned != null ? `${exp.scanned} scanned` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {(exp?.bands ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={`${row.count} services · ${row.addresses} addresses`}
            onPress={() => onOpen('services', row.query)}
          />
        ))}
        {(exp?.top_services ?? []).map((row) => (
          <ListRow
            key={row.key}
            title={row.label}
            subtitle={`${row.count}${row.detail ? ` · ${row.detail}` : ''}`}
            onPress={() => onOpen('services', row.query)}
          />
        ))}
        {(exp?.coverage ?? []).map((row) => (
          <Text key={row.key} variant="caption" tone="muted">
            {row.label} · {row.count}
            {row.detail ? ` · ${row.detail}` : ''}
          </Text>
        ))}
        {(origins.data?.findings ?? []).map((finding) => (
          <ListRow
            key={`${finding.kind}-${finding.exposed.host}-${finding.exposed.ip ?? ''}`}
            title={originTitle(finding.kind)}
            subtitle={[
              finding.confidence,
              finding.exposed.host,
              finding.exposed.ip,
              finding.exposed.port ? `port ${finding.exposed.port}` : null,
              finding.fronted_total ? `${finding.fronted_total} fronted` : null,
              finding.sensitive_ports.length ? `sensitive ${finding.sensitive_ports.join(', ')}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => finding.query && onOpen('web_assets', finding.query)}
          />
        ))}
        {(origins.data?.findings ?? []).flatMap((finding) =>
          (finding.evidence ?? []).map((row) => (
            <Text key={`${finding.kind}-${row.kind}-${row.value}`} variant="caption" tone="muted">
              {row.label}: {row.value}
            </Text>
          )),
        )}
        {origins.data && !origins.data.findings.length ? (
          <Text tone="muted">No origin findings.</Text>
        ) : null}
      </Card>

      <Card title="Hosting">
        <Text>
          {formatCount(hosting.data?.attributed ?? 0)} attributed · {formatCount(hosting.data?.networks ?? 0)} networks ·{' '}
          {formatCount(hosting.data?.resolving ?? 0)} resolving of {formatCount(hosting.data?.hosts ?? 0)}
        </Text>
        {(hosting.data?.fronting ?? []).map((row) => (
          <ListRow
            key={row.kind}
            title={row.label}
            subtitle={formatCount(row.count)}
            onPress={() => row.query && onOpen('web_assets', row.query)}
          />
        ))}
        {(hosting.data?.by_network ?? []).map((n) => (
          <ListRow
            key={n.id}
            title={n.label}
            subtitle={`${n.count} hosts${n.detail ? ` · ${n.detail}` : ''}${
              n.fronting?.length ? ` · ${n.fronting.map((f) => f.label).join(', ')}` : ''
            }`}
            onPress={() => n.query && onOpen('web_assets', n.query)}
          />
        ))}
        {hosting.data && !hosting.data.by_network.length ? <Text tone="muted">No hosting networks recorded.</Text> : null}
      </Card>

      <Card title="Hygiene">
        <Text>
          {formatCount(hygiene.data?.warning ?? 0)} warning · {formatCount(hygiene.data?.clean ?? 0)} clean ·{' '}
          {formatCount(hygiene.data?.pending ?? 0)} pending · {formatCount(hygiene.data?.evaluated ?? 0)} evaluated of{' '}
          {formatCount(hygiene.data?.hosts ?? 0)}
        </Text>
        {(hygiene.data?.checks ?? []).map((check) => (
          <ListRow
            key={check.key}
            title={hygieneLabel(check.key)}
            subtitle={`${check.failing} failing of ${check.applicable}`}
            onPress={() => onOpen('web_assets', check.query)}
          />
        ))}
        {hygiene.data && !hygiene.data.checks.length ? <Text tone="muted">No hygiene checks recorded.</Text> : null}
      </Card>

      <Card title="Domain posture">
        {posture.data?.covered ? (
          <>
            <Text>
              {formatCount(posture.data.warning)} warning · {formatCount(posture.data.spoofable)} spoofable ·{' '}
              {formatCount(posture.data.zone_count)} zones · {formatCount(posture.data.clean)} clean ·{' '}
              {formatCount(posture.data.evaluated)} evaluated
            </Text>
            {(posture.data.checks ?? []).map((check) => (
              <ListRow
                key={check.key}
                title={postureLabel(check.key)}
                subtitle={`${check.failing} failing of ${check.applicable}`}
                onPress={() => onOpen('web_assets', check.query)}
              />
            ))}
          </>
        ) : (
          <Text tone="muted">Domain posture was not covered for this scan.</Text>
        )}
      </Card>
    </View>
  );
}
