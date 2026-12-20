import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type {
  EndpointRow,
  IpGroup,
  Secret,
  Service,
  SoftwareCve,
  Vulnerability,
  WebAsset,
} from '@/types/api';
import { Badge, ListRow, SeverityBadge, Text } from './ui';

export const VULN_STATES = ['open', 'confirmed', 'false_positive', 'accepted'] as const;
export const VULN_STATE_LABELS: Record<string, string> = {
  open: 'Open',
  confirmed: 'Confirmed',
  false_positive: 'False positive',
  accepted: 'Risk accepted',
};

function Meta({ children }: { children: React.ReactNode }) {
  return <View style={styles.meta}>{children}</View>;
}

function statusTone(code: number | null) {
  if (!code) return 'outline' as const;
  if (code < 300) return 'success' as const;
  if (code < 400) return 'info' as const;
  if (code < 500) return 'warning' as const;
  return 'destructive' as const;
}

export function WebAssetRow({ item }: { item: WebAsset }) {
  return (
    <ListRow
      mono
      chevron={false}
      title={item.name}
      subtitle={item.page_title ?? item.http_url ?? item.resolved_ips.join(', ')}
      meta={
        <Meta>
          {item.http_status ? <Badge label={String(item.http_status)} tone={statusTone(item.http_status)} /> : null}
          {!item.is_active ? <Badge label="Not live" tone="outline" /> : null}
          {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
          {item.waf ? <Badge label={`WAF ${item.waf}`} tone="warning" /> : null}
          {item.vuln_count ? (
            <SeverityBadge severity={item.vuln_severity ?? 'info'} count={item.vuln_count} />
          ) : null}
          {item.tech.slice(0, 4).map((t) => (
            <Badge key={t} label={t} />
          ))}
        </Meta>
      }
    />
  );
}

export function VulnerabilityRow({
  item,
  projectId,
}: {
  item: Vulnerability;
  projectId?: string;
}) {
  return (
    <ListRow
      title={item.template_name}
      subtitle={item.host ?? item.url ?? item.target_value ?? item.matched_at}
      meta={
        <Meta>
          <SeverityBadge severity={item.severity} />
          {item.is_kev ? <Badge label="KEV" tone="destructive" /> : null}
          {item.is_new ? <Badge label="New" tone="info" /> : null}
          {item.state !== 'open' ? <Badge label={VULN_STATE_LABELS[item.state] ?? item.state} tone="outline" /> : null}
          {item.cve_ids.slice(0, 2).map((cve) => (
            <Text key={cve} variant="mono" tone="muted">
              {cve}
            </Text>
          ))}
        </Meta>
      }
      onPress={() =>
        router.push({
          pathname: '/finding/[id]',
          params: { id: item.id, scanId: item.scan_id, projectId },
        })
      }
    />
  );
}

export function EndpointRowView({ item }: { item: EndpointRow }) {
  return (
    <ListRow
      mono
      chevron={false}
      title={item.path || '/'}
      subtitle={item.host}
      meta={
        <Meta>
          {item.status_code ? <Badge label={String(item.status_code)} tone={statusTone(item.status_code)} /> : null}
          {item.methods.slice(0, 3).map((m) => (
            <Badge key={m} label={m} tone="outline" />
          ))}
          {item.params.length ? <Badge label={`${item.params.length} params`} /> : null}
          <Text variant="caption" tone="muted">
            {item.primary_source}
          </Text>
        </Meta>
      }
    />
  );
}

export function ServiceRow({ item }: { item: Service }) {
  return (
    <ListRow
      mono
      chevron={false}
      title={`${item.ip}:${item.port}/${item.protocol}`}
      subtitle={[item.service_name ?? item.description, item.product, item.version].filter(Boolean).join(' ')}
      meta={
        <Meta>
          {item.is_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
          {item.is_new ? <Badge label="New" tone="info" /> : null}
          {item.tls ? <Badge label="TLS" tone="outline" /> : null}
          {item.host_count ? <Badge label={`${item.host_count} hosts`} /> : null}
          {item.asn_org ? (
            <Text variant="caption" tone="muted">
              {item.asn_org}
            </Text>
          ) : null}
        </Meta>
      }
    />
  );
}

export function IpRow({ item }: { item: IpGroup }) {
  return (
    <ListRow
      mono
      chevron={false}
      title={item.ip}
      subtitle={[item.asn ? `AS${item.asn}` : null, item.asn_org, item.country].filter(Boolean).join(' · ')}
      meta={
        <Meta>
          {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
          {item.port_count ? <Badge label={`${item.port_count} ports`} /> : null}
          {item.host_count ? <Badge label={`${item.host_count} hosts`} /> : null}
          {item.has_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
        </Meta>
      }
    />
  );
}

export function SoftwareRow({ item }: { item: SoftwareCve }) {
  return (
    <ListRow
      chevron={false}
      title={`${item.cve} · ${item.product} ${item.version}`}
      subtitle={item.host ?? item.url ?? item.target_value}
      meta={
        <Meta>
          <SeverityBadge severity={item.severity} />
          {item.is_kev ? <Badge label="KEV" tone="destructive" /> : null}
          <Badge label={item.confidence_label} tone="outline" />
          {item.fixed_in ? (
            <Text variant="caption" tone="muted">
              Fixed in {item.fixed_in}
            </Text>
          ) : null}
        </Meta>
      }
    />
  );
}

export function SecretRow({ item }: { item: Secret }) {
  return (
    <ListRow
      chevron={false}
      title={item.kind_label}
      subtitle={item.url || item.host}
      meta={
        <Meta>
          <Badge label={item.state_label} tone="outline" />
          {item.is_new ? <Badge label="New" tone="info" /> : null}
          <Badge label={item.vendor} />
          <Text variant="mono" tone="muted">
            {item.value}
          </Text>
        </Meta>
      }
    />
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
});
