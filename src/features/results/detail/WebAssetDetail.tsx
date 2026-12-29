import { exactToken, filterToken } from '../query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { get } from '@/api/client';
import { scopeQuery, type ResultScope } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { Badge, Button, Text, toast } from '@/components/ui';
import { formatDateTime } from '@/utils/format';
import { openExternalUrl } from '@/utils/links';
import { isPrivateIp } from '@/utils/network';
import { toQuery } from '@/api/url';
import type { EndpointTreeNode, HostBrief, HttpAssetDetail, SubdomainCorrelation, WebAsset } from '@/types/api';
import { dimensionApi, scansApi } from '@/api/resources';
import { CodeBlock, FilterChips, KV, Section } from './parts';
import { useFeature } from '@/store/useSessionStore';

interface Props {
  item: WebAsset;
  scope: ResultScope;
  onFilter: (token: string) => void;
}

export function WebAssetDetail({ item, scope, onFilter }: Props) {
  const [viewer, setViewer] = useState(false);
  const correlation = useQuery({
    queryKey: ['detail', 'web-asset-correlation', scope.projectId, item.id],
    queryFn: () =>
      get<SubdomainCorrelation>(`/subdomains/correlation${scopeQuery(scope, { name: item.name })}`),
  });
  // The row id is the subdomain's; the HTTP asset id comes from the correlation.
  const assetId = correlation.data?.primary_asset?.id;
  const http = useQuery({
    queryKey: ['detail', 'http-asset', scope.projectId, assetId],
    queryFn: () =>
      get<HttpAssetDetail>(`/http-assets/${encodeURIComponent(assetId ?? '')}${toQuery({ project_id: scope.projectId })}`),
    enabled: !!item.http_url && !!assetId,
    retry: false,
    // Response bodies can hold secrets; do not keep them once the sheet closes.
    gcTime: 0,
  });
  const headers = http.data
    ? Object.entries(http.data.response_headers ?? {})
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
        .join('\n')
    : '';

  return (
    <>
      {item.screenshot_path ? (
        <>
          <AuthedImage
            path={item.screenshot_path}
            style={{ height: 180 }}
            contentFit="cover"
            onPress={() => setViewer(true)}
            accessibilityLabel={`Screenshot of ${item.name}`}
          />
          <ImageViewer path={viewer ? item.screenshot_path : null} title={item.name} onClose={() => setViewer(false)} />
        </>
      ) : null}
      {(item.render_count ?? 0) > 1 && item.render_hash ? (
        <Button
          title={`${item.render_count} web assets show this screenshot`}
          size="sm"
          variant="outline"
          onPress={() => onFilter(filterToken('screenshot', item.render_hash!))}
        />
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {item.http_status ? <Badge label={String(item.http_status)} /> : null}
        {!item.is_active ? <Badge label="Not live" tone="outline" /> : null}
        {item.is_wildcard ? <Badge label="Wildcard" tone="outline" /> : null}
        {item.is_important ? <Badge label="Important" tone="info" /> : null}
        {item.tls_expired ? <Badge label="TLS expired" tone="warning" /> : null}
        {item.tls_self_signed ? <Badge label="Self-signed TLS" tone="outline" /> : null}
        {!item.tls_expired &&
        item.tls_not_after &&
        new Date(item.tls_not_after).getTime() > Date.now() &&
        new Date(item.tls_not_after).getTime() < Date.now() + 30 * 86_400_000 ? (
          <Badge
            label={`Expires in ${Math.round((new Date(item.tls_not_after).getTime() - Date.now()) / 86_400_000)}d`}
            tone="warning"
          />
        ) : null}
        {item.resolved_ips.find(isPrivateIp) ? (
          <Badge label={`Private address ${item.resolved_ips.find(isPrivateIp)}`} tone="warning" />
        ) : null}
        {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
        {item.waf ? <Badge label={`WAF ${item.waf}`} tone="warning" /> : null}
      </View>

      {item.http_url ? (
        <Button title="Open in browser" size="sm" variant="outline" onPress={() => void openExternalUrl(item.http_url)} />
      ) : null}

      <Section title="Response">
        <KV label="URL" value={item.http_url} mono />
        <KV label="Title" value={item.page_title} />
        {(item.title_count ?? 0) > 1 && item.page_title ? (
          <Button
            title={`${item.title_count} web assets show this page`}
            size="sm"
            variant="outline"
            onPress={() => onFilter(exactToken('title', item.page_title!))}
          />
        ) : null}
        <KV label="Web server" value={item.webserver} />
        <KV label="CNAME" value={item.cname} mono />
        <KV label="Target" value={item.target_value} mono />
        <KV label="Discovered" value={item.discovered_at} />
        {item.sources?.length ? <KV label="Sources" value={item.sources.join(', ')} /> : null}
        {item.hygiene_issues?.length ? <KV label="Hygiene" value={item.hygiene_issues.join(', ')} /> : null}
        {item.posture_issues?.length ? <KV label="Posture" value={item.posture_issues.join(', ')} /> : null}
        <KV label="Final URL" value={http.data?.final_url} mono />
        <KV label="Content type" value={http.data?.content_type} />
        <KV label="Length" value={http.data?.content_length} />
        <KV label="Response time" value={http.data?.response_time} />
        <KV label="IP" value={http.data?.ip} mono />
        <KV label="ASN" value={http.data?.asn ? `AS${http.data.asn}${http.data.asn_org ? ` · ${http.data.asn_org}` : ''}` : null} />
        <KV label="JARM" value={http.data?.jarm} mono />
        <KV label="Content hash" value={http.data?.content_hash} mono />
        <KV label="Favicon hash" value={http.data?.favicon_hash ?? item.favicon_hash} mono />
        {item.favicon_hash ? (
          <Button
            title={
              (item.favicon_count ?? 0) > 1
                ? `Filter favicon · shared by ${item.favicon_count}`
                : 'Filter by favicon'
            }
            size="sm"
            variant="outline"
            onPress={() => onFilter(filterToken('favicon', item.favicon_hash!))}
          />
        ) : null}
      </Section>

      {http.data?.hygiene?.length ? (
        <Section title="Web hygiene">
          {http.data.hygiene.map((check) => (
            <View key={check.key} style={{ gap: 2 }}>
              <Text>
                {check.key.replace(/_/g, ' ')} · {check.failed ? 'Failing' : 'Passed'}
              </Text>
              {check.evidence ? (
                <Text variant="caption" tone="muted">
                  {check.evidence}
                </Text>
              ) : null}
            </View>
          ))}
        </Section>
      ) : null}

      {http.data?.ai_service || http.data?.ai_models?.length ? (
        <Section title="AI services">
          <KV label="Service" value={http.data.ai_service} />
          <KV label="Category" value={http.data.ai_category} />
          <KV label="Endpoint" value={http.data.ai_endpoint} mono />
          <KV label="Models" value={http.data.ai_models?.join(', ')} />
        </Section>
      ) : null}

      {http.data?.tls_not_after || http.data?.tls_version || item.tls_not_after ? (
        <Section title="TLS certificate">
          <KV
            label="Protocol"
            value={[http.data?.tls_version, http.data?.tls_cipher].filter(Boolean).join(' · ') || null}
          />
          <KV label="Subject" value={http.data?.tls_subject_cn ?? http.data?.tls_subject_dn} mono />
          <KV label="Issuer" value={http.data?.tls_issuer_cn ?? http.data?.tls_issuer} />
          <KV label="Issuer org" value={http.data?.tls_issuer_org} />
          <KV label="Serial" value={http.data?.tls_serial} mono />
          <KV label="Fingerprint" value={http.data?.tls_fingerprint} mono />
          <KV label="Issued" value={http.data?.tls_not_before ? formatDateTime(http.data.tls_not_before) : null} />
          <KV
            label="Expires"
            value={
              http.data?.tls_not_after || item.tls_not_after
                ? formatDateTime(http.data?.tls_not_after ?? item.tls_not_after)
                : null
            }
          />
          {http.data?.tls_sans?.length ? <KV label="Names" value={http.data.tls_sans.join(', ')} mono /> : null}
        </Section>
      ) : null}

      {item.matched_in?.length ? (
        <Section title="Matched in">
          {item.matched_in.map((match) => (
            <View key={`${match.field}:${match.term}`} style={{ gap: 2 }}>
              <Text>
                {match.label} contains “{match.term}”
              </Text>
              {match.snippet ? (
                <Text variant="caption" tone="muted">
                  {match.snippet}
                </Text>
              ) : null}
            </View>
          ))}
        </Section>
      ) : null}

      {item.cross_links?.length ? (
        <Section title="Cross links">
          <FilterChips
            items={item.cross_links.map((link) => ({
              label: `${link.label} · ${link.hosts} hosts`,
              token: link.query,
            }))}
            onFilter={onFilter}
          />
        </Section>
      ) : null}

      <Section title="Technology">
        <FilterChips items={item.tech.map((t) => ({ label: t, token: filterToken('tech', String(t)) }))} onFilter={onFilter} />
      </Section>

      <Section title="Addresses">
        <FilterChips
          items={item.resolved_ips.map((ip) => ({ label: ip, token: filterToken('ip', String(ip)) }))}
          onFilter={onFilter}
        />
      </Section>

      <Section title="Open ports">
        {correlation.isLoading ? <ActivityIndicator /> : null}
        {correlation.data?.ports.map((p) => (
          <KV
            key={p.id}
            label={`${p.number}/${p.protocol}`}
            value={[p.service_name, p.product, p.version].filter(Boolean).join(' ') || p.state}
          />
        ))}
        {correlation.data && !correlation.data.ports.length ? <Text tone="muted">No ports recorded.</Text> : null}
      </Section>

      <HostStructure host={item.name} scope={scope} onFilter={onFilter} />
      {scope.scanId ? <HostRechecks host={item.name} scanId={scope.scanId} projectId={scope.projectId} /> : null}

      {correlation.data?.related.length ? (
        <Section title="Related">
          <FilterChips
            items={correlation.data.related
              .filter((r) => r.query)
              .map((r) => ({ label: `${r.label || r.value} · ${r.total}`, token: r.query }))}
            onFilter={onFilter}
          />
        </Section>
      ) : null}

      {http.data?.raw_request ? (
        <Section title={http.data.values_masked ? 'Request (values withheld)' : 'Request'}>
          <CodeBlock text={http.data.raw_request} label="Request" max={3000} sensitive />
        </Section>
      ) : null}
      {headers ? (
        <Section title="Response headers">
          <CodeBlock text={headers} label="Headers" sensitive />
        </Section>
      ) : null}
      {http.data?.response_body ? (
        <Section title={http.data.values_masked ? 'Response body (values withheld)' : 'Response body'}>
          <CodeBlock text={http.data.response_body} label="Body" max={3000} sensitive />
        </Section>
      ) : null}
    </>
  );
}

function HostStructure({
  host,
  scope,
  onFilter,
}: {
  host: string;
  scope: ResultScope;
  onFilter: (token: string) => void;
}) {
  const canScan = useFeature('scans');
  const [hideStatic, setHideStatic] = useState(true);
  const brief = useQuery({
    queryKey: ['detail', 'host-structure', scope.projectId, scope.scanId, host, hideStatic],
    queryFn: () => dimensionApi.hostBrief(scope, host, hideStatic),
  });
  const [treeSize, setTreeSize] = useState(40);
  const tree = useQuery({
    queryKey: ['detail', 'host-tree', scope.projectId, scope.scanId, host, treeSize, hideStatic],
    queryFn: () =>
      dimensionApi.endpointTree(scope, 'host', { host, hide_static: hideStatic, page: 1, size: Math.min(200, treeSize) }),
  });
  const facts: HostBrief | undefined = brief.data;
  return (
    <Section title="Host structure">
      <Button
        title={hideStatic ? 'Show static files' : 'Hide static files'}
        size="sm"
        variant="outline"
        onPress={() => setHideStatic((v) => !v)}
      />
      {brief.isLoading || tree.isLoading ? <ActivityIndicator /> : null}
      {brief.error ? <Text tone="destructive">Host brief could not be loaded.</Text> : null}
      {tree.error ? <Text tone="destructive">Host tree could not be loaded.</Text> : null}
      {facts ? (
        <>
          <Text variant="caption" tone="muted">
            {[
              `${facts.total} endpoints`,
              `${facts.probed} probed`,
              `${facts.live} live`,
              `${facts.with_params} with parameters`,
              `${facts.api} API`,
              `${facts.interesting} interesting`,
              `${facts.findings} findings`,
              facts.gone ? `${facts.gone} gone` : null,
              hideStatic && facts.static_total ? `${facts.static_total} static hidden` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {Object.entries(facts.by_class).map(([key, count]) => (
            <Text key={key} variant="caption" tone="muted">
              {key.replace(/_/g, ' ')} · {count}
            </Text>
          ))}
          {facts.params.map((row) => (
            <Text key={row.name} variant="caption" tone="muted">
              Parameter {row.name} · {row.count}
              {row.interest ? ` · ${row.interest}` : ''}
            </Text>
          ))}
        </>
      ) : null}
      {canScan && scope.scanId ? (
        <Button
          title="Verify this host"
          size="sm"
          variant="outline"
          onPress={() =>
            void dimensionApi
              .endpointsVerify(scope, { host, dir_path: null, limit: 200 })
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
      <HostNodes nodes={tree.data?.nodes ?? []} onFilter={onFilter} scope={scope} canScan={canScan} />
      {tree.data?.truncated && treeSize < 200 ? (
        <Button title="Show more paths" size="sm" variant="outline" onPress={() => setTreeSize((n) => Math.min(200, n + 40))} />
      ) : null}
      {tree.data?.truncated && treeSize >= 200 ? (
        <Text variant="caption" tone="muted">
          This host has more paths than the tree can show. Open the endpoint tree to narrow the query.
        </Text>
      ) : null}
      {tree.data && !tree.data.nodes.length ? <Text tone="muted">No paths recorded for this host.</Text> : null}
    </Section>
  );
}

function HostRechecks({ host, scanId, projectId }: { host: string; scanId: string; projectId: string }) {
  const rechecks = useQuery({
    queryKey: ['detail', 'rechecks', projectId, scanId],
    queryFn: () => scansApi.rechecks(scanId, projectId),
  });
  const rows = (rechecks.data ?? []).filter((row) => row.asset_key === host);
  return (
    <Section title="Re-checks">
      {rechecks.isLoading ? <ActivityIndicator /> : null}
      {rechecks.error ? <Text tone="destructive">Re-checks could not be loaded.</Text> : null}
      {rows.map((row) => (
        <View key={row.id} style={{ gap: 2 }}>
          <Text>
            {row.status}
            {row.changed ? ' · changed' : ' · unchanged'}
            {row.duration_seconds != null ? ` · ${row.duration_seconds}s` : ''}
          </Text>
          {row.changes
            .filter((change) => !change.untested)
            .map((change) => (
              <Text key={change.field} variant="caption" tone="muted">
                {change.label}: {change.before ?? 'none'} → {change.after ?? 'none'}
              </Text>
            ))}
          {row.stage_titles.length ? (
            <Text variant="caption" tone="muted">
              {row.stage_titles.join(' · ')}
            </Text>
          ) : null}
        </View>
      ))}
      {rechecks.data && !rows.length ? <Text tone="muted">No re-checks for this host.</Text> : null}
    </Section>
  );
}

function HostNodes({
  nodes,
  onFilter,
  scope,
  canScan,
  depth = 0,
}: {
  nodes: EndpointTreeNode[];
  onFilter: (token: string) => void;
  scope: ResultScope;
  canScan: boolean;
  depth?: number;
}) {
  return (
    <View style={{ paddingLeft: depth ? 12 : 0, gap: 4 }}>
      {nodes.map((node) => (
        <View key={node.key}>
          <Button
            title={node.name || node.path || '/'}
            size="sm"
            variant="ghost"
            onPress={() => node.query && onFilter(node.query)}
          />
          {canScan && scope.scanId && node.host && node.unprobed && node.kind !== 'group' ? (
            <Button
              title={node.kind === 'host' ? 'Verify this host' : `Verify ${node.path || '/'}`}
              size="sm"
              variant="ghost"
              onPress={() =>
                void dimensionApi
                  .endpointsVerify(scope, {
                    host: String(node.host),
                    dir_path: node.kind === 'host' ? null : node.path || null,
                    limit: 200,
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
          {node.children?.length ? (
            <HostNodes nodes={node.children} onFilter={onFilter} scope={scope} canScan={canScan} depth={depth + 1} />
          ) : null}
        </View>
      ))}
    </View>
  );
}
