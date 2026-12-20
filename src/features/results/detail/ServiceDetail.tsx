import { filterToken } from '../query';
import { useState } from 'react';
import { View } from 'react-native';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { Badge } from '@/components/ui';
import type { Service } from '@/types/api';
import { CodeBlock, FilterChips, KV, Section } from './parts';

export function ServiceDetail({ item, onFilter }: { item: Service; onFilter: (token: string) => void }) {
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
        {item.tls ? <Badge label="TLS" tone="outline" /> : null}
        <Badge label={item.service_class} />
      </View>
      <Section title="Service">
        <KV label="Address" value={`${item.ip}:${item.port}/${item.protocol}`} mono />
        <KV label="Service" value={item.service_name ?? item.description} />
        <KV label="Product" value={item.product} />
        <KV label="Version" value={item.version} />
        <KV label="URL" value={item.url} mono />
        <KV label="Title" value={item.title} />
        <KV label="Status" value={item.status_code} />
        <KV label="Network" value={[item.asn_org, item.country].filter(Boolean).join(' · ')} />
        <KV label="Target" value={item.target_value} mono />
      </Section>
      {item.banner ? (
        <Section title="Banner">
          <CodeBlock text={item.banner} label="Banner" />
        </Section>
      ) : null}
      <Section title={`Hosts (${item.host_count})`}>
        <FilterChips items={item.hosts.map((h) => ({ label: h, token: filterToken('host', String(h)) }))} onFilter={onFilter} />
      </Section>
      <Section title="Narrow to">
        <FilterChips
          items={[
            { label: `ip:${item.ip}`, token: filterToken('ip', String(item.ip)) },
            { label: `port:${item.port}`, token: filterToken('port', String(item.port)) },
          ]}
          onFilter={onFilter}
        />
      </Section>
    </>
  );
}
