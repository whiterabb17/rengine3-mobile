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
import { AuthedImage } from './AuthedImage';
import { isPrivateIp } from '@/utils/network';
import { Badge, ListRow, SeverityBadge, Text } from './ui';

const DAY = 86_400_000;

function certLabel(item: WebAsset): string | null {
  if (item.tls_self_signed) return 'Self-signed';
  if (item.tls_expired) return 'TLS expired';
  if (!item.tls_not_after) return null;
  const remaining = new Date(item.tls_not_after).getTime() - Date.now();
  if (remaining < 0) return 'TLS expired';
  if (remaining < 30 * DAY) return `Expires in ${Math.round(remaining / DAY)}d`;
  return null;
}

export const VULN_STATES = ['open', 'confirmed', 'false_positive', 'accepted'] as const;
export const VULN_STATE_LABELS: Record<string, string> = {
  open: 'Open',
  confirmed: 'Confirmed',
  false_positive: 'False positive',
  accepted: 'Risk accepted',
};

/** Explorer wiring every row accepts: open its detail, start or toggle selection. */
export interface RowProps<T> {
  item: T;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
}

function Meta({ children }: { children: React.ReactNode }) {
  return <View style={styles.meta}>{children}</View>;
}

export function statusTone(code: number | null | undefined) {
  if (!code) return 'outline' as const;
  if (code < 300) return 'success' as const;
  if (code < 400) return 'info' as const;
  if (code < 500) return 'warning' as const;
  return 'destructive' as const;
}

export function WebAssetRow({ item, onPress, onLongPress, selected }: RowProps<WebAsset>) {
  return (
    <ListRow
      mono
      chevron={!!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
      leading={
        item.screenshot_path ? (
          <AuthedImage path={item.screenshot_path} style={{ width: 72, height: 44 }} contentFit="cover" />
        ) : undefined
      }
      title={item.name}
      subtitle={item.page_title ?? item.http_url ?? item.resolved_ips.join(', ')}
      meta={
        <Meta>
          {item.http_status ? <Badge label={String(item.http_status)} tone={statusTone(item.http_status)} /> : null}
          {!item.is_active ? <Badge label="Not live" tone="outline" /> : null}
          {item.is_wildcard ? <Badge label="Wildcard" tone="outline" /> : null}
          {item.is_important ? <Badge label="Important" tone="info" /> : null}
          {certLabel(item) ? <Badge label={certLabel(item)!} tone="warning" /> : null}
          {item.resolved_ips.find(isPrivateIp) ? <Badge label="Private address" tone="warning" /> : null}
          {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
          {item.waf ? <Badge label={`WAF ${item.waf}`} tone="warning" /> : null}
          {item.vuln_count ? (
            <SeverityBadge severity={item.vuln_severity ?? 'info'} count={item.vuln_count} />
          ) : null}
          {item.tech.slice(0, 4).map((t) => (
            <Badge key={t} label={t} />
          ))}
          {(item.matched_in ?? []).slice(0, 3).map((match) => (
            <Badge key={`${match.field}:${match.term}`} label={`${match.label}: ${match.term}`} tone="info" />
          ))}
        </Meta>
      }
    />
  );
}

export function openFinding(item: Pick<Vulnerability, 'id' | 'scan_id'>, projectId?: string) {
  router.push({
    pathname: '/finding/[id]',
    params: { id: item.id, scanId: item.scan_id, projectId },
  });
}

export function VulnerabilityRow({
  item,
  projectId,
  onPress,
  onLongPress,
  selected,
}: RowProps<Vulnerability> & { projectId?: string }) {
  return (
    <ListRow
      title={item.template_name}
      subtitle={item.host ?? item.url ?? item.target_value ?? item.matched_at}
      selected={selected}
      onLongPress={onLongPress}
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
      onPress={onPress ?? (() => openFinding(item, projectId))}
    />
  );
}

export function EndpointRowView({ item, onPress, onLongPress, selected }: RowProps<EndpointRow>) {
  return (
    <ListRow
      mono
      chevron={!!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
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

export function ServiceRow({ item, onPress, onLongPress, selected }: RowProps<Service>) {
  return (
    <ListRow
      mono
      chevron={!!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
      leading={
        item.screenshot_path ? (
          <AuthedImage path={item.screenshot_path} style={{ width: 72, height: 44 }} contentFit="cover" />
        ) : undefined
      }
      title={`${item.ip}:${item.port}/${item.protocol}`}
      subtitle={[item.service_name ?? item.description, item.product, item.version, item.title].filter(Boolean).join(' ')}
      meta={
        <Meta>
          {item.status_code ? <Badge label={String(item.status_code)} tone={statusTone(item.status_code)} /> : null}
          {item.is_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
          {item.is_new ? <Badge label="New" tone="info" /> : null}
          {item.tls ? <Badge label="TLS" tone="outline" /> : null}
          {item.is_cdn ? <Badge label={item.cdn_name ?? 'CDN'} tone="info" /> : null}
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

export function IpRow({ item, onPress, onLongPress, selected }: RowProps<IpGroup>) {
  return (
    <ListRow
      mono
      chevron={!!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
      title={item.ip}
      subtitle={[item.ptr_hostnames[0], item.asn ? `AS${item.asn}` : null, item.asn_org, item.country]
        .filter(Boolean)
        .join(' · ')}
      meta={
        <Meta>
          {isPrivateIp(item.ip) ? <Badge label="Private range" tone="warning" /> : null}
          {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
          {item.port_count ? <Badge label={`${item.port_count} ports`} /> : null}
          {item.host_count ? <Badge label={`${item.host_count} hosts`} /> : null}
          {item.has_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
        </Meta>
      }
    />
  );
}

export function SoftwareRow({ item, onPress, onLongPress, selected }: RowProps<SoftwareCve>) {
  return (
    <ListRow
      chevron={!!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
      title={`${item.cve} · ${item.name} ${item.version}`}
      subtitle={item.host ?? item.url ?? item.target_value}
      meta={
        <Meta>
          <SeverityBadge severity={item.severity} />
          {item.is_kev ? <Badge label="KEV" tone="destructive" /> : null}
          {item.kev_ransomware ? <Badge label="Ransomware" tone="destructive" /> : null}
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

export function SecretRow({ item, onPress, onLongPress, selected }: RowProps<Secret>) {
  return (
    <ListRow
      chevron={!!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      selected={selected}
      title={item.kind_label}
      subtitle={item.url || item.host}
      meta={
        <Meta>
          <Badge label={item.state_label} tone="outline" />
          {item.is_new ? <Badge label="New" tone="info" /> : null}
          <Badge label={item.vendor} />
          <Text variant="mono" tone="muted">
            {(item.value ?? '').split('\n')[0]}
          </Text>
        </Meta>
      }
    />
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
});
