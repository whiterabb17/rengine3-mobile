import { filterToken } from '../query';
import { View } from 'react-native';
import { Badge, Text } from '@/components/ui';
import type { IpGroup } from '@/types/api';
import { FilterChips, KV, Section } from './parts';

export function IpDetail({ item, onFilter }: { item: IpGroup; onFilter: (token: string) => void }) {
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Badge label={`IPv${item.version}`} tone="outline" />
        {item.cdn_name ? <Badge label={item.cdn_name} tone="info" /> : null}
        {item.has_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
        {item.is_alive === false ? <Badge label="Not alive" tone="outline" /> : null}
      </View>
      <Section title="Network">
        <KV label="Address" value={item.ip} mono />
        <KV label="ASN" value={item.asn ? `AS${item.asn}` : null} />
        <KV label="Organization" value={item.asn_org} />
        <KV label="Country" value={item.country} />
        <KV label="Prefix" value={item.prefix} mono />
      </Section>
      <Section title="Reverse DNS">
        {item.ptr_hostnames.length ? (
          <FilterChips items={item.ptr_hostnames.map((h) => ({ label: h, token: filterToken('host', String(h)) }))} onFilter={onFilter} />
        ) : (
          <Text tone="muted">No PTR records.</Text>
        )}
      </Section>
      <Section title={`Open ports (${item.port_count})`}>
        {item.ports?.map((p) => (
          <KV
            key={p.id}
            label={`${p.number}/${p.protocol}`}
            value={[p.service_name, p.product, p.version].filter(Boolean).join(' ') || p.state}
          />
        ))}
        {!item.ports?.length ? <Text tone="muted">No open ports.</Text> : null}
      </Section>
      <Section title={`Hosts (${item.host_count})`}>
        <FilterChips items={item.hosts.map((h) => ({ label: h, token: filterToken('host', String(h)) }))} onFilter={onFilter} />
      </Section>
    </>
  );
}
