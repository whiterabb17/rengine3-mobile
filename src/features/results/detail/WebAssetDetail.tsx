import { filterToken } from '../query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { get } from '@/api/client';
import { scopeQuery, type ResultScope } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { Badge, Text } from '@/components/ui';
import { toQuery } from '@/api/url';
import type { HttpAssetDetail, SubdomainCorrelation, WebAsset } from '@/types/api';
import { CodeBlock, FilterChips, KV, Section } from './parts';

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

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {item.http_status ? <Badge label={String(item.http_status)} /> : null}
        {!item.is_active ? <Badge label="Not live" tone="outline" /> : null}
        {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
        {item.waf ? <Badge label={`WAF ${item.waf}`} tone="warning" /> : null}
      </View>

      <Section title="Response">
        <KV label="URL" value={item.http_url} mono />
        <KV label="Title" value={item.page_title} />
        <KV label="Web server" value={item.webserver} />
        <KV label="Target" value={item.target_value} mono />
        <KV label="Discovered" value={item.discovered_at} />
        <KV label="TLS subject" value={http.data?.tls_subject_dn} mono />
        <KV label="TLS issuer" value={http.data?.tls_issuer_cn} mono />
      </Section>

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

      {headers ? (
        <Section title="Response headers">
          <CodeBlock text={headers} label="Headers" />
        </Section>
      ) : null}
      {http.data?.response_body ? (
        <Section title={http.data.values_masked ? 'Response body (values withheld)' : 'Response body'}>
          <CodeBlock text={http.data.response_body} label="Body" max={3000} />
        </Section>
      ) : null}
    </>
  );
}
