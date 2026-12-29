import { exactToken, filterToken } from '../query';
import { router } from 'expo-router';
import { View } from 'react-native';
import type { ResultScope } from '@/api/resources';
import { Badge, Button, Text } from '@/components/ui';
import type { IpGroup } from '@/types/api';
import { isPrivateIp } from '@/utils/network';
import { FilterChips, KV, Section } from './parts';

const SENSITIVE_PORTS = new Set([
  21, 22, 23, 25, 53, 111, 135, 139, 389, 445, 512, 513, 514, 623, 873, 1080, 1433, 1521, 1723, 2049, 2181, 2375, 2376,
  2379, 3306, 3389, 4369, 5432, 5601, 5672, 5900, 5901, 5984, 6379, 8086, 9042, 9092, 9160, 9200, 9300, 11211, 15672,
  27017, 27018, 50000,
]);

function openDimension(dimension: 'services' | 'web_assets', scope: ResultScope, q: string) {
  router.push({
    pathname: '/surface/[dimension]',
    params: {
      dimension,
      q,
      projectId: scope.projectId,
      ...(scope.scanId ? { scanId: scope.scanId } : {}),
      ...(scope.targetId ? { targetId: scope.targetId } : {}),
    },
  });
}

export function IpDetail({
  item,
  scope,
  onFilter,
}: {
  item: IpGroup;
  scope: ResultScope;
  onFilter: (token: string) => void;
}) {
  const sensitive = (item.ports ?? []).filter((p) => SENSITIVE_PORTS.has(p.number));
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Badge label={`IPv${item.version}`} tone="outline" />
        {isPrivateIp(item.ip) ? <Badge label="Private range" tone="warning" /> : null}
        {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
        {item.has_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
        {item.is_alive === false ? <Badge label="Not alive" tone="outline" /> : null}
        {item.is_alive ? <Badge label="Responding" tone="outline" /> : null}
      </View>
      <Section title="Network">
        <KV label="Address" value={item.ip} mono />
        <KV label="ASN" value={item.asn ? `AS${item.asn}` : null} />
        <KV label="Organization" value={item.asn_org} />
        <KV label="Country" value={item.country} />
        <KV label="Prefix" value={item.prefix} mono />
        <KV label="Responding" value={item.is_alive == null ? null : item.is_alive ? 'Yes' : 'No'} />
        {item.targets?.length ? <KV label="Targets" value={item.targets.join(', ')} mono /> : null}
      </Section>
      <Section title="Reverse DNS">
        {item.ptr_hostnames.length ? (
          <FilterChips items={item.ptr_hostnames.map((h) => ({ label: h, token: filterToken('ptr', String(h)) }))} onFilter={onFilter} />
        ) : (
          <Text tone="muted">No PTR records.</Text>
        )}
      </Section>
      <Section title={`Open ports (${item.port_count})`}>
        {item.ports?.length ? (
          <>
            <Button
              title={`${item.ports.length} in Services`}
              size="sm"
              variant="outline"
              onPress={() => openDimension('services', scope, filterToken('ip', item.ip))}
            />
            <FilterChips
              items={item.ports.map((p) => ({
                label: `${p.number}${p.service_name ? `/${p.service_name}` : ''}`,
                token: filterToken('port', String(p.number)),
              }))}
              onFilter={onFilter}
            />
          </>
        ) : null}
        {item.ports?.map((p) => (
          <KV
            key={p.id}
            label={`${p.number}/${p.protocol}`}
            value={[p.service_name, p.product, p.version].filter(Boolean).join(' ') || p.state}
          />
        ))}
        {sensitive.length ? (
          <Text variant="caption" tone="warning">
            Sensitive ports: {sensitive.map((p) => p.number).join(', ')}
          </Text>
        ) : null}
        {!item.ports?.length ? <Text tone="muted">No open ports.</Text> : null}
      </Section>
      <Section title={`Hosts (${item.host_count})`}>
        {item.host_count ? (
          <Button
            title={`${item.host_count} in Web assets`}
            size="sm"
            variant="outline"
            onPress={() => openDimension('web_assets', scope, filterToken('ip', item.ip))}
          />
        ) : null}
        <FilterChips items={item.hosts.map((h) => ({ label: h, token: filterToken('host', String(h)) }))} onFilter={onFilter} />
      </Section>
      <Section title="Narrow to">
        <FilterChips
          items={[
            { label: item.ip, token: exactToken('ip', item.ip) },
            ...(item.country ? [{ label: item.country, token: exactToken('country', item.country) }] : []),
            ...(item.prefix ? [{ label: item.prefix, token: exactToken('prefix', item.prefix) }] : []),
            ...(item.asn ? [{ label: `AS${item.asn}`, token: filterToken('asn', String(item.asn)) }] : []),
          ]}
          onFilter={onFilter}
        />
      </Section>
    </>
  );
}
