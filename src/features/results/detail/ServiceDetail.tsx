import { exactToken, filterToken } from '../query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { ResultScope } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { Badge, Button } from '@/components/ui';
import type { Service } from '@/types/api';
import { openExternalUrl } from '@/utils/links';
import { CodeBlock, FilterChips, KV, Section } from './parts';

const SOURCE_LABELS: Record<string, string> = {
  naabu: 'Port scan',
  internetdb: 'External scanner',
  http_probe: 'HTTP probe',
  banner: 'Service banner',
  seed: 'Seeded',
  shodan: 'Shodan',
};

const SCAN_POLICY_LABELS: Record<string, string> = {
  full: 'Scanned in full',
  web: 'Web ports only',
  skip: 'Not scanned',
};

export function ServiceDetail({
  item,
  scope,
  onFilter,
}: {
  item: Service;
  scope: ResultScope;
  onFilter: (token: string) => void;
}) {
  const [viewer, setViewer] = useState(false);
  return (
    <>
      {item.screenshot_path ? (
        <>
          <AuthedImage
            path={item.screenshot_path}
            style={{ height: 160 }}
            onPress={() => setViewer(true)}
            accessibilityLabel="Service screenshot"
          />
          <ImageViewer path={viewer ? item.screenshot_path! : null} title={`${item.ip}:${item.port}`} onClose={() => setViewer(false)} />
        </>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {item.is_sensitive ? <Badge label="Sensitive" tone="destructive" /> : null}
        {item.is_new ? <Badge label="New" tone="info" /> : null}
        {item.is_http ? <Badge label="HTTP" tone="outline" /> : null}
        {item.tls ? <Badge label="TLS" tone="outline" /> : null}
        {item.is_cdn ? <Badge label={item.cdn_name ?? 'CDN'} tone="info" /> : null}
        <Badge label={item.service_class} />
      </View>
      {item.url ? (
        <Button title="Open in browser" size="sm" variant="outline" onPress={() => void openExternalUrl(item.url)} />
      ) : null}
      <Section title="Service">
        <KV label="Address" value={`${item.ip}:${item.port}/${item.protocol}`} mono />
        <KV label="Service" value={item.service_name ?? (item.registered ? item.description : 'Not identified')} />
        {item.description ? <KV label="Description" value={item.description} /> : null}
        {item.registered && !item.service_name ? (
          <KV label="IANA" value={`Registration for port ${item.port}. The running service is not identified.`} />
        ) : null}
        <KV label="Class" value={item.service_class} />
        <KV label="Product" value={item.product} />
        <KV label="Version" value={item.version} />
        <KV label="Source" value={item.source ? (SOURCE_LABELS[item.source] ?? item.source) : null} />
        <KV label="Scan coverage" value={item.scan_policy ? (SCAN_POLICY_LABELS[item.scan_policy] ?? item.scan_policy) : null} />
        <KV label="URL" value={item.url} mono />
        <KV label="Title" value={item.title} />
        <KV label="Status" value={item.status_code} />
        <KV label="Web assets" value={item.web_count} />
        <KV label="ASN" value={item.asn ? `AS${item.asn}` : null} />
        <KV label="Network" value={[item.asn_org, item.country, item.prefix].filter(Boolean).join(' · ')} />
        <KV label="Target" value={item.target_value} mono />
        {item.ai_services?.length ? <KV label="AI services" value={item.ai_services.join(', ')} /> : null}
        {item.ai_models?.length ? <KV label="AI models" value={item.ai_models.join(', ')} /> : null}
      </Section>
      {item.banner ? (
        <Section title="Banner">
          <CodeBlock text={item.banner} label="Banner" />
        </Section>
      ) : null}
      <Section title={`Hosts (${item.host_count})`}>
        {item.host_count ? (
          <Button
            title={`${item.host_count} in Web assets`}
            size="sm"
            variant="outline"
            onPress={() =>
              router.push({
                pathname: '/surface/[dimension]',
                params: {
                  dimension: 'web_assets',
                  q: filterToken('ip', item.ip),
                  projectId: scope.projectId,
                  ...(scope.scanId ? { scanId: scope.scanId } : {}),
                  ...(scope.targetId ? { targetId: scope.targetId } : {}),
                },
              })
            }
          />
        ) : null}
        <FilterChips items={item.hosts.map((h) => ({ label: h, token: filterToken('host', String(h)) }))} onFilter={onFilter} />
      </Section>
      <Button
        title="Open in IP addresses"
        size="sm"
        variant="outline"
        onPress={() =>
          router.push({
            pathname: '/surface/[dimension]',
            params: {
              dimension: 'ips',
              q: filterToken('ip', item.ip),
              projectId: scope.projectId,
              ...(scope.scanId ? { scanId: scope.scanId } : {}),
              ...(scope.targetId ? { targetId: scope.targetId } : {}),
            },
          })
        }
      />
      <Section title="Narrow to">
        <FilterChips
          items={[
            { label: `ip:${item.ip}`, token: filterToken('ip', String(item.ip)) },
            { label: `port:${item.port}`, token: filterToken('port', String(item.port)) },
            ...(item.service_name ? [{ label: item.service_name, token: exactToken('service', item.service_name) }] : []),
            ...(item.product ? [{ label: item.product, token: exactToken('product', item.product) }] : []),
            ...(item.source ? [{ label: item.source, token: exactToken('source', item.source) }] : []),
          ]}
          onFilter={onFilter}
        />
      </Section>
    </>
  );
}
