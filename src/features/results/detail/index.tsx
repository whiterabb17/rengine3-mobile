import { StyleSheet, View } from 'react-native';
import type { ResultScope } from '@/api/resources';
import { Button, Sheet, Text } from '@/components/ui';
import type { Dimension } from '@/config/surface';
import type { EndpointRow, IpGroup, Secret, Service, SoftwareCve, WebAsset } from '@/types/api';
import { EndpointDetail } from './EndpointDetail';
import { IpDetail } from './IpDetail';
import { SecretDetail } from './SecretDetail';
import { ServiceDetail } from './ServiceDetail';
import { SoftwareDetail } from './SoftwareDetail';
import { WebAssetDetail } from './WebAssetDetail';

interface Props {
  dimension: Dimension;
  scope: ResultScope;
  items: Record<string, unknown>[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** Appends a query clause to the list behind the sheet. */
  onFilter: (token: string) => void;
  /** Opens the host tree on this endpoint. */
  onStructure?: (token: string) => void;
}

function titleOf(dimension: Dimension, item: Record<string, unknown>): string {
  switch (dimension) {
    case 'web_assets':
      return (item as unknown as WebAsset).name;
    case 'endpoints':
      return (item as unknown as EndpointRow).path || '/';
    case 'services': {
      const s = item as unknown as Service;
      return `${s.ip}:${s.port}`;
    }
    case 'ips':
      return (item as unknown as IpGroup).ip;
    case 'software': {
      const s = item as unknown as SoftwareCve;
      return `${s.cve} · ${s.name}`;
    }
    case 'secrets':
      return (item as unknown as Secret).kind_label;
    default:
      return 'Details';
  }
}

/** One result in a bottom sheet, with previous and next across the loaded list. */
export function ResultDetail({ dimension, scope, items, index, onIndex, onClose, onFilter, onStructure }: Props) {
  const item = items[index];
  if (!item) return null;
  const key = String((item as { id?: string; ip?: string }).id ?? (item as { ip?: string }).ip);
  const rowScan = typeof (item as { scan_id?: unknown }).scan_id === 'string' ? (item as { scan_id: string }).scan_id : undefined;
  const rowScope = { ...scope, scanId: scope.scanId || rowScan };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={titleOf(dimension, item)}
      footer={
        <View style={styles.footer}>
          <Button
            title="Previous"
            variant="outline"
            style={styles.flex}
            disabled={index <= 0}
            onPress={() => onIndex(index - 1)}
          />
          <Text variant="caption" tone="muted">
            {index + 1} / {items.length}
          </Text>
          <Button
            title="Next"
            variant="outline"
            style={styles.flex}
            disabled={index >= items.length - 1}
            onPress={() => onIndex(index + 1)}
          />
        </View>
      }
    >
      <View key={key} style={styles.body}>
        {dimension === 'web_assets' ? <WebAssetDetail item={item as unknown as WebAsset} scope={rowScope} onFilter={onFilter} /> : null}
        {dimension === 'endpoints' ? (
          <EndpointDetail
            item={item as unknown as EndpointRow}
            scope={rowScope}
            onFilter={onFilter}
            onStructure={onStructure}
          />
        ) : null}
        {dimension === 'services' ? (
          <ServiceDetail item={item as unknown as Service} scope={rowScope} onFilter={onFilter} />
        ) : null}
        {dimension === 'ips' ? <IpDetail item={item as unknown as IpGroup} scope={rowScope} onFilter={onFilter} /> : null}
        {dimension === 'software' ? <SoftwareDetail item={item as unknown as SoftwareCve} onFilter={onFilter} /> : null}
        {dimension === 'secrets' ? <SecretDetail item={item as unknown as Secret} scope={rowScope} onFilter={onFilter} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  body: { gap: 12 },
});
