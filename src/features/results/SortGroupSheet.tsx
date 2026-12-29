import { ArrowDown, ArrowUp, Check } from 'lucide-react-native';
import { View } from 'react-native';
import { ListRow, Sheet, Text } from '@/components/ui';
import type { Dimension } from '@/config/surface';
import { useColors } from '@/theme/ThemeProvider';
import type { QuerySchema } from '@/types/api';
import { DIMENSION_CONFIGS, type ExplorerState } from './dimensions';
import { useFeature } from '@/store/useSessionStore';

interface Props {
  visible: boolean;
  onClose: () => void;
  dimension: Dimension;
  state: ExplorerState;
  onChange: (state: ExplorerState) => void;
  groupBy: string | null;
  onGroupBy: (key: string | null) => void;
  schema: QuerySchema | undefined;
}

/** Sort order, group-by and example queries for one dimension. */
export function SortGroupSheet({ visible, onClose, dimension, state, onChange, groupBy, onGroupBy, schema }: Props) {
  const c = useColors();
  const cfg = DIMENSION_CONFIGS[dimension];
  const holdsSecrets = useFeature('secrets');
  const groupDims = (cfg.groups ? (schema?.group_dimensions ?? []) : []).filter(
    (g) => dimension !== 'secrets' || holdsSecrets || g.key !== 'value',
  );

  const pickSort = (key: string) => {
    if (key === state.sort) {
      onChange({ ...state, order: state.order === 'asc' ? 'desc' : 'asc' });
      return;
    }
    const spec = cfg.sorts.find((s) => s.key === key);
    onChange({ ...state, sort: key, order: spec?.order ?? 'asc' });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Sort and group">
      <Text variant="label">Sort by</Text>
      <View>
        {cfg.sorts.map((s) => {
          const on = s.key === state.sort;
          const Arrow = state.order === 'asc' ? ArrowUp : ArrowDown;
          return (
            <ListRow
              key={s.key}
              title={s.label}
              subtitle={on ? (state.order === 'asc' ? 'Ascending · tap to reverse' : 'Descending · tap to reverse') : null}
              chevron={false}
              trailing={on ? <Arrow size={18} color={c.primary} /> : null}
              onPress={() => pickSort(s.key)}
            />
          );
        })}
      </View>

      {groupDims.length ? (
        <>
          <Text variant="label">Group by</Text>
          <View>
            <ListRow
              title="No grouping"
              chevron={false}
              trailing={!groupBy ? <Check size={18} color={c.primary} /> : null}
              onPress={() => {
                onGroupBy(null);
                onClose();
              }}
            />
            {groupDims.map((g) => (
              <ListRow
                key={g.key}
                title={g.label}
                subtitle={g.description}
                chevron={false}
                trailing={groupBy === g.key ? <Check size={18} color={c.primary} /> : null}
                onPress={() => {
                  onGroupBy(g.key);
                  onClose();
                }}
              />
            ))}
          </View>
        </>
      ) : null}

      {schema?.examples.length ? (
        <>
          <Text variant="label">Example queries</Text>
          <View>
            {schema.examples.map((e) => (
              <ListRow
                key={e.query}
                title={e.query}
                subtitle={e.description}
                mono
                chevron={false}
                onPress={() => {
                  onChange({ ...state, q: e.query });
                  onClose();
                }}
              />
            ))}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}
