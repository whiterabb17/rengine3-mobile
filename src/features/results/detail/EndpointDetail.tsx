import { exactToken, filterToken } from '../query';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, View } from 'react-native';
import { get } from '@/api/client';
import { dimensionApi, type ResultScope } from '@/api/resources';
import { toQuery } from '@/api/url';
import { Badge, Button, Text, toast } from '@/components/ui';
import { statusTone } from '@/components/ResultRows';
import type { EndpointDetail as Detail, EndpointRow } from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { openExternalUrl } from '@/utils/links';
import { CodeBlock, copyText, FilterChips, KV, Section } from './parts';
import { useFeature } from '@/store/useSessionStore';

interface Props {
  item: EndpointRow;
  scope: ResultScope;
  onFilter: (token: string) => void;
  onStructure?: (token: string) => void;
}

const INTEREST_LABELS: Record<string, string> = {
  idor: 'Object reference',
  open_redirect: 'Open redirect',
  ssrf: 'Server-side request',
  traversal: 'Path traversal',
  sqli: 'SQL injection',
  xss: 'Cross-site scripting',
  rce: 'Command execution',
  ssti: 'Template injection',
  upload: 'File upload',
  debug: 'Debug switch',
  vcs: 'Version control',
  secrets: 'Credential file',
  backup: 'Backup or temporary file',
  admin: 'Administrative interface',
  api_doc: 'API documentation',
  debug_endpoint: 'Diagnostic endpoint',
  auth: 'Authentication',
  infra: 'Infrastructure service',
};

const SOURCE_LABELS: Record<string, string> = {
  seed: 'Site root',
  response_mining: 'Response mining',
  crawl: 'Crawl',
  robots: 'robots.txt',
  sitemap: 'sitemap.xml',
  archive: 'Archive',
  deep_archive: 'Deep archive',
  js: 'JavaScript',
  fuzz: 'Content discovery',
  param_mining: 'Parameter mining',
  vuln_scan: 'Vulnerability scan',
  proxy: 'Proxy',
  import: 'Imported',
  api_spec: 'API specification',
  other: 'Other',
};

const SENSITIVE_INTEREST = new Set(['vcs', 'secrets', 'backup']);

function curlFor(endpoint: { url: string; methods: string[] }): string {
  const method = endpoint.methods.find((m) => m !== 'GET' && /^[A-Z]+$/.test(m)) ?? 'GET';
  const flag = method === 'GET' ? '' : ` -X ${method}`;
  return `curl -sk${flag} '${endpoint.url.replace(/'/g, `'\\''`)}'`;
}

function directoryOf(path: string | undefined): string | null {
  if (!path || path === '/') return '/';
  const cut = path.lastIndexOf('/');
  return cut <= 0 ? '/' : `${path.slice(0, cut)}/`;
}

function sampleLine(sample: Record<string, unknown> | unknown): string {
  if (sample && typeof sample === 'object' && !Array.isArray(sample)) {
    return Object.entries(sample as Record<string, unknown>)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join('&');
  }
  return String(sample);
}

export function EndpointDetail({ item, scope, onFilter, onStructure }: Props) {
  const canScan = useFeature('scans');
  const query = useQuery({
    queryKey: ['detail', 'endpoint', scope.projectId, item.id],
    queryFn: () => get<Detail>(`/endpoints/${encodeURIComponent(item.id)}${toQuery({ scan_id: item.scan_id })}`),
  });
  const d = {
    ...item,
    ...(query.data ?? {}),
    params: query.data?.params ?? item.params ?? [],
    methods: query.data?.methods ?? item.methods ?? [],
    sources: query.data?.sources ?? item.sources ?? [],
    interest: query.data?.interest ?? item.interest ?? [],
    tech: query.data?.tech ?? item.tech ?? [],
    evidence: query.data?.evidence ?? [],
  };

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {d.status_code ? <Badge label={String(d.status_code)} tone={statusTone(d.status_code)} /> : null}
        {d.methods.map((m) => (
          <Badge key={m} label={m} tone="outline" />
        ))}
        {d.endpoint_class ? <Badge label={d.endpoint_class.replace(/_/g, ' ')} tone="outline" /> : null}
        {!d.is_probed ? <Badge label="Not probed" tone="outline" /> : null}
        {d.is_new ? <Badge label="New" tone="info" /> : null}
      </View>
      <CodeBlock text={d.url} label="URL" />
      {d.url ? (
        <Button title="Open in browser" size="sm" variant="outline" onPress={() => void openExternalUrl(d.url)} />
      ) : null}
      <Button
        title="Copy curl"
        size="sm"
        variant="outline"
        onPress={() => void copyText(curlFor(d), 'curl')}
      />
      {canScan && scope.scanId && d.host ? (
        <Button
          title="Verify this folder"
          size="sm"
          variant="outline"
          onPress={() =>
            void dimensionApi
              .endpointsVerify(scope, {
                host: String(d.host),
                dir_path: d.dir_path || directoryOf(d.path),
                limit: 50,
              })
              .then((r) =>
                toast.success(
                  r.accepted
                    ? `Queued ${r.queued} endpoints${r.unverified ? ` · ${r.unverified} still unverified` : ''}`
                    : 'Verification was not accepted for this scan.',
                ),
              )
              .catch((e) => toast.error(e))
          }
        />
      ) : null}
      <Button
        title="Show in structure"
        size="sm"
        variant="outline"
        onPress={() => {
          const token = `${exactToken('host', d.host)} ${exactToken('path', d.path || '/')}`;
          if (onStructure) onStructure(token);
          else onFilter(token);
        }}
      />

      <Section title="Location">
        <KV label="Host" value={d.host} mono />
        <KV label="Path" value={d.path} mono />
        <KV label="Directory" value={d.dir_path} mono />
        <KV label="Scheme" value={d.scheme} />
        <KV label="Port" value={d.port} />
        <KV label="Depth" value={d.depth} />
        <KV label="Found on" value={d.found_on} mono />
      </Section>

      <Section title="Response">
        {!d.is_probed ? <Text tone="muted">Not requested.</Text> : null}
        <KV label="Content type" value={d.content_type} />
        <KV label="Length" value={d.content_length} />
        <KV label="Words" value={d.words} />
        <KV label="Lines" value={d.lines} />
        <KV label="Response time" value={d.response_time} />
        <KV label="Title" value={d.title} />
        <KV label="Redirect" value={d.redirect_location} mono />
        <KV label="Siblings" value={d.siblings} />
        {d.tech?.length ? (
          <FilterChips items={d.tech.map((name) => ({ label: name, token: filterToken('tech', String(name)) }))} onFilter={onFilter} />
        ) : null}
      </Section>

      <Section title="Parameters">
        <FilterChips items={d.params.map((p) => ({ label: p, token: filterToken('param', String(p)) }))} onFilter={onFilter} />
        {!d.params.length ? <Text tone="muted">No parameters seen.</Text> : null}
        {d.params.length && d.variants ? (
          <Text variant="caption" tone="muted">
            Seen with {d.variants}
            {d.more_variants ? ' or more' : ''} {d.variants === 1 ? 'value set' : 'value sets'}.
          </Text>
        ) : null}
        {(d.param_samples ?? []).slice(0, 5).map((sample, index) => (
          <Text key={index} variant="mono" tone="muted">
            {sampleLine(sample)}
          </Text>
        ))}
      </Section>

      <Section title="Interest">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(d.interest ?? []).map((value) => (
            <Badge
              key={value}
              label={INTEREST_LABELS[value] ?? value}
              tone={SENSITIVE_INTEREST.has(value) ? 'destructive' : 'warning'}
            />
          ))}
        </View>
        <FilterChips
          items={(d.interest ?? []).map((value) => ({
            label: INTEREST_LABELS[value] ?? value,
            token: filterToken('interest', String(value)),
          }))}
          onFilter={onFilter}
        />
        {!(d.interest ?? []).length ? <Text tone="muted">No interest signals.</Text> : null}
      </Section>

      <Section title="Discovered by">
        <KV label="Primary" value={SOURCE_LABELS[d.primary_source] ?? d.primary_source} />
        <FilterChips
          items={(d.sources ?? []).map((s) => ({
            label: SOURCE_LABELS[s] ?? s,
            token: filterToken('source', String(s)),
          }))}
          onFilter={onFilter}
        />
      </Section>

      {query.isLoading ? <ActivityIndicator /> : null}
      {d.evidence?.length ? (
        <Section title="Evidence">
          {d.evidence.map((e, index) => (
            <View key={`${e.source ?? 'src'}-${index}`} style={{ gap: 2 }}>
              <Text>{e.label ?? SOURCE_LABELS[e.source ?? ''] ?? e.source ?? 'Source'}</Text>
              {e.kind && e.kind !== 'active' ? (
                <Text variant="caption" tone="muted">
                  Passive source · no request sent
                </Text>
              ) : null}
              {e.detail ? (
                <Text variant="caption" tone="muted">
                  {e.detail}
                </Text>
              ) : null}
              {e.found_on ? (
                <Text variant="mono" tone="muted">
                  {e.found_on}
                </Text>
              ) : null}
              {e.observed_at ? (
                <Text variant="caption" tone="muted">
                  {formatDateTime(e.observed_at)}
                </Text>
              ) : null}
            </View>
          ))}
        </Section>
      ) : null}
    </>
  );
}
