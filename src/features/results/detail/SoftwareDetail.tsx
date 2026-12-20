import { filterToken } from '../query';
import { View } from 'react-native';
import { Badge, SeverityBadge, Text } from '@/components/ui';
import type { SoftwareCve } from '@/types/api';
import { FilterChips, KV, Section } from './parts';

export function SoftwareDetail({ item, onFilter }: { item: SoftwareCve; onFilter: (token: string) => void }) {
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <SeverityBadge severity={item.severity} />
        {item.is_kev ? <Badge label="KEV" tone="destructive" /> : null}
        {item.is_new ? <Badge label="New" tone="info" /> : null}
        <Badge label={item.confidence_label} tone="outline" />
      </View>
      <Section title="Match">
        <KV label="CVE" value={item.cve} mono />
        <KV label="Software" value={`${item.vendor} ${item.product} ${item.version}`.trim()} />
        <KV label="CVSS" value={item.cvss_score} />
        <KV label="EPSS" value={item.epss_score !== null ? `${(item.epss_score * 100).toFixed(1)}%` : null} />
        <KV label="Fixed in" value={item.fixed_in} />
        <KV label="Host" value={item.host} mono />
        <KV label="URL" value={item.url} mono />
        <KV label="Target" value={item.target_value} mono />
      </Section>
      {item.description ? (
        <Section title="Description">
          <Text>{item.description}</Text>
        </Section>
      ) : null}
      <Section title="Narrow to">
        <FilterChips
          items={[
            { label: item.cve, token: filterToken('cve', String(item.cve)) },
            { label: item.product, token: filterToken('product', String(item.product)) },
            ...(item.vendor ? [{ label: item.vendor, token: filterToken('vendor', String(item.vendor)) }] : []),
          ]}
          onFilter={onFilter}
        />
      </Section>
    </>
  );
}
