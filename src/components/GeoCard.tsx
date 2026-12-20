import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { countryName } from '@/config/country-geo';
import { explorerApi } from '@/features/results/api';
import { useTargetScope } from '@/hooks/useTargetScope';
import { scopeSignature } from '@/store/useScopeStore';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { formatCount } from '@/utils/format';
import { Globe } from './Globe';
import { Card, Skeleton, Text } from './ui';

const TOP = 5;

/** Regional-indicator flag for a two-letter country code. */
export function flagOf(code: string): string {
  const cc = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '';
  return String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

function percent(n: number): string {
  if (n > 0 && n < 1) return '<1%';
  return `${Math.round(n)}%`;
}

const openCountry = (code?: string) =>
  router.push({
    pathname: '/surface/[dimension]',
    params: code ? { dimension: 'ips', q: `country:${code.toUpperCase()}` } : { dimension: 'ips' },
  });

/** The web dashboard's geography cell: IP addresses by country on a spinning globe. */
export function GeoCard({ projectId }: { projectId: string }) {
  const c = useColors();
  const { scope } = useTargetScope();
  const [active, setActive] = useState<string | null>(null);
  const facets = useQuery({
    queryKey: ['dashboard', 'ip-facets', projectId, scopeSignature(scope)],
    queryFn: () => explorerApi.facets('ips', { projectId, filter: scope }),
  });

  const entries = (facets.data?.country ?? []).map((f) => ({ code: f.value, count: f.count }));
  if (facets.isSuccess && !entries.length) return null;

  const total = entries.reduce((n, e) => n + e.count, 0);
  const top = entries.slice(0, TOP);
  const rest = entries.length - top.length;
  const restCount = entries.slice(TOP).reduce((n, e) => n + e.count, 0);
  const max = Math.max(1, ...top.map((e) => e.count));

  return (
    <Card
      title="IP addresses by country"
      action={
        <Pressable onPress={() => openCountry()} hitSlop={8}>
          <Text variant="caption" tone="primary">
            IP addresses
          </Text>
        </Pressable>
      }
    >
      {facets.isLoading ? (
        <Skeleton height={220} />
      ) : (
        <View style={styles.body}>
          <Globe entries={entries} size={220} activeCode={active} onPick={openCountry} />
          <View style={styles.list}>
            {top.map((e) => (
              <Pressable
                key={e.code}
                onPress={() => openCountry(e.code)}
                onPressIn={() => setActive(e.code)}
                onPressOut={() => setActive(null)}
                accessibilityRole="link"
                accessibilityLabel={`${countryName(e.code)}, ${e.count} addresses`}
                style={styles.item}
              >
                <View style={styles.row}>
                  <Text>{flagOf(e.code)}</Text>
                  <Text numberOfLines={1} style={styles.name}>
                    {countryName(e.code)}
                  </Text>
                  <Text variant="label">{formatCount(e.count)}</Text>
                  <Text variant="caption" tone="muted" style={styles.pct}>
                    {percent(total ? (e.count / total) * 100 : 0)}
                  </Text>
                </View>
                <View style={[styles.track, { backgroundColor: c.muted }]}>
                  <View
                    style={[
                      styles.fill,
                      {
                        backgroundColor: c.chart[0],
                        width: `${Math.max(1.5, (e.count / max) * 100)}%`,
                        opacity: active && active !== e.code ? 0.4 : 1,
                      },
                    ]}
                  />
                </View>
              </Pressable>
            ))}
          </View>
          <Text variant="caption" tone="muted">
            {rest > 0
              ? `${formatCount(restCount)} more in ${rest} other ${rest === 1 ? 'country' : 'countries'}`
              : `${formatCount(total)} addresses with a country`}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: 12 },
  list: { alignSelf: 'stretch', gap: 8 },
  item: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1 },
  pct: { width: 36, textAlign: 'right' },
  track: { height: 3, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
});
