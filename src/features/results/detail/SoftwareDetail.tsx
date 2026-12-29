import { filterToken } from '../query';
import { View } from 'react-native';
import { Badge, Button, SeverityBadge, Text } from '@/components/ui';
import type { SoftwareCve } from '@/types/api';
import { openExternalUrl } from '@/utils/links';
import { FilterChips, KV, Section } from './parts';

function nvdUrl(cve: string): string {
  return `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}`;
}

export function SoftwareDetail({ item, onFilter }: { item: SoftwareCve; onFilter: (token: string) => void }) {
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <SeverityBadge severity={item.severity} />
        {item.is_kev ? <Badge label="KEV" tone="destructive" /> : null}
        {item.kev_ransomware ? <Badge label="Ransomware" tone="destructive" /> : null}
        {item.is_new ? <Badge label="New" tone="info" /> : null}
        <Badge label={item.confidence_label} tone="outline" />
      </View>
      <Button title="Open on NVD" size="sm" variant="outline" onPress={() => void openExternalUrl(nvdUrl(item.cve))} />
      <Text tone="muted">
        Inferred from the reported version against{' '}
        {item.range_source === 'record' ? 'the CVE record' : 'the NVD corpus'}. No request was sent.
      </Text>
      <Section title="Match">
        <KV label="CVE" value={item.cve} mono />
        <KV label="Software" value={`${item.name} ${item.version}`.trim()} />
        <KV label="NVD product" value={`${item.vendor}:${item.product}`} mono />
        <KV label="Version check" value={item.version_check} />
        <KV label="Range source" value={item.range_source_label ?? item.range_source} />
        {item.range_source === 'record' ? (
          <Text variant="caption" tone="muted">
            The affected versions the CVE&apos;s publisher states. NVD has not analysed this CVE.
          </Text>
        ) : item.range_source === 'nvd' ? (
          <Text variant="caption" tone="muted">
            The affected versions NVD states for the CVE.
          </Text>
        ) : null}
        <KV label="Evidence" value={item.evidence_label ?? item.evidence} />
        {item.evidence === 'inferred' ? (
          <Text variant="caption" tone="muted">
            The reported version falls inside the affected range.
          </Text>
        ) : null}
        <KV label="Version source" value={item.version_source_label ?? item.version_source} />
        <KV label="CPE" value={item.cpe} mono />
        <KV label="Confidence" value={item.confidence_label} />
        {item.confidence === 'high' ? (
          <Text variant="caption" tone="muted">
            The server stated the version and NVD names no further condition.
          </Text>
        ) : item.confidence === 'medium' ? (
          <Text variant="caption" tone="muted">
            One part of the match is unverified.
          </Text>
        ) : item.confidence === 'low' ? (
          <Text variant="caption" tone="muted">
            Two or more parts of the match are unverified.
          </Text>
        ) : null}
        <KV label="CVSS" value={item.cvss_score} />
        <KV
          label="EPSS"
          value={
            item.epss_score !== null
              ? `${(item.epss_score * 100).toFixed(1)}%${
                  item.epss_percentile != null ? ` · ${(item.epss_percentile * 100).toFixed(0)}th percentile` : ''
                } in the next 30 days`
              : 'Not scored'
          }
        />
        <KV label="Rank" value={item.exploit_score != null ? `${item.exploit_score} / 100` : null} />
        <KV
          label="Fixed in"
          value={
            item.fixed_in
              ? `${item.name} ${item.fixed_in}${item.fixed_in_assets ? ` · ${item.fixed_in_assets} assets` : ''}`
              : null
          }
        />
        <KV label="KEV due" value={item.kev_due_date} />
        <KV label="Host" value={item.host} mono />
        <KV label="IP" value={item.ip} mono />
        <KV label="Port" value={item.port} />
        <KV label="URL" value={item.url} mono />
        <KV label="Target" value={item.target_value} mono />
        <KV label="Seen" value={item.discovered_at} />
      </Section>
      {item.caveats?.length ? (
        <Section title="Caveats">
          {item.caveats.map((caveat) => (
            <View key={`${caveat.kind}-${caveat.label}`} style={{ gap: 2 }}>
              <Text>{caveat.label}</Text>
              {caveat.kind === 'backport' ? (
                <Text variant="caption" tone="muted">
                  The banner names a distribution build. Fixes may land without a version change.
                </Text>
              ) : caveat.kind === 'conditional' ? (
                <Text variant="caption" tone="muted">
                  NVD ties this CVE to a further component not identified on the asset.
                </Text>
              ) : caveat.kind === 'fingerprint' ? (
                <Text variant="caption" tone="muted">
                  The version was read from the page body.
                </Text>
              ) : caveat.kind === 'coarse' ? (
                <Text variant="caption" tone="muted">
                  Only a major version was reported. The match covers every release in that series.
                </Text>
              ) : null}
            </View>
          ))}
        </Section>
      ) : null}
      {item.description ? (
        <Section title="Description">
          <Text>{item.description}</Text>
        </Section>
      ) : null}
      <Section title="Narrow to">
        <FilterChips
          items={[
            { label: item.cve, token: filterToken('cve', String(item.cve)) },
            { label: item.name, token: filterToken('software', String(item.name)) },
            { label: item.product, token: filterToken('product', String(item.product)) },
            ...(item.vendor ? [{ label: item.vendor, token: filterToken('vendor', String(item.vendor)) }] : []),
            ...(item.range_source ? [{ label: item.range_source_label ?? item.range_source, token: filterToken('range', item.range_source) }] : []),
          ]}
          onFilter={onFilter}
        />
      </Section>
    </>
  );
}
