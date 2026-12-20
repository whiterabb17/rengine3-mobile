import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button, Chip, ErrorState, Sheet, Text } from '@/components/ui';
import type { Dimension } from '@/config/surface';
import type { FacetEntry } from '@/types/api';
import { DIMENSION_CONFIGS, toggleFacet, type ExplorerState } from './dimensions';

const SHOWN = 12;

interface Props {
  visible: boolean;
  onClose: () => void;
  dimension: Dimension;
  state: ExplorerState;
  onChange: (state: ExplorerState) => void;
  facets: Record<string, FacetEntry[]> | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

/** Facet values with counts across the whole scope; picks narrow the list live. */
export function FacetSheet({ visible, onClose, dimension, state, onChange, facets, loading, error, onRetry }: Props) {
  const cfg = DIMENSION_CONFIGS[dimension];
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = cfg.facets
    .map((spec) => ({ spec, entries: facets?.[spec.key] ?? [] }))
    .filter((g) => g.entries.length || state.facets[g.spec.key]?.length);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Filters"
      footer={
        <View style={styles.footer}>
          <Button
            title="Clear filters"
            variant="outline"
            style={styles.flex}
            disabled={!Object.keys(state.facets).length}
            onPress={() => onChange({ ...state, facets: {} })}
          />
          <Button title="Done" style={styles.flex} onPress={onClose} />
        </View>
      }
    >
      {loading ? <ActivityIndicator /> : null}
      {error ? <ErrorState error={error} onRetry={onRetry} /> : null}
      {!loading && !error && !groups.length ? (
        <Text tone="muted">No facet values in this scope yet.</Text>
      ) : null}
      {groups.map(({ spec, entries }) => {
        const picked = state.facets[spec.key] ?? [];
        // Keep picked values visible even when the scope no longer reports them.
        const known = new Set(entries.map((e) => e.value));
        const all = [...picked.filter((v) => !known.has(v)).map((v) => ({ value: v, label: v, count: 0 })), ...entries];
        const open = expanded[spec.key];
        const shown = open ? all : all.slice(0, SHOWN);
        return (
          <View key={spec.key} style={styles.group}>
            <Text variant="label">
              {spec.label}
              {spec.single ? <Text variant="caption" tone="muted">  · one value</Text> : null}
            </Text>
            <View style={styles.wrap}>
              {shown.map((e) => (
                <Chip
                  key={e.value}
                  label={e.label}
                  count={e.count || null}
                  selected={picked.includes(e.value)}
                  onPress={() => onChange(toggleFacet(dimension, state, spec.key, e.value))}
                />
              ))}
            </View>
            {all.length > SHOWN ? (
              <Button
                title={open ? 'Show fewer' : `Show all ${all.length}`}
                variant="ghost"
                size="sm"
                onPress={() => setExpanded({ ...expanded, [spec.key]: !open })}
              />
            ) : null}
          </View>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  group: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
