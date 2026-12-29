import { useMemo } from 'react';
import { View } from 'react-native';
import { Chip, ListRow, Sheet, Text } from '@/components/ui';
import type { FacetEntry, QueryLead, QuerySchema } from '@/types/api';
import { joinQuery } from './query';
import { applyQuerySuggestion, querySuggestions, suggestionKeepsDraft } from './query-suggest';

interface Props {
  visible: boolean;
  onClose: () => void;
  schema: QuerySchema | undefined;
  facets?: Record<string, FacetEntry[]>;
  query: string;
  recents: string[];
  leads?: QueryLead[];
  onPick: (query: string) => void;
  onDraft?: (query: string) => void;
}

export function QueryAssist({ visible, onClose, schema, facets, query, recents, leads, onPick, onDraft }: Props) {
  const suggestions = useMemo(() => querySuggestions(schema, query, facets), [schema, query, facets]);

  const apply = (insert: string) => {
    const next = applyQuerySuggestion(query, insert);
    if (suggestionKeepsDraft(insert)) onDraft?.(next);
    else {
      onPick(next);
      onClose();
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Query help">
      {recents.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {recents.map((q) => (
            <Chip
              key={q}
              label={q}
              mono
              onPress={() => {
                onPick(q);
                onClose();
              }}
            />
          ))}
        </View>
      ) : null}
      {leads?.length ? <Text variant="label">Suggested queries</Text> : null}
      {leads?.map((lead) => (
        <ListRow
          key={lead.query}
          title={lead.query}
          subtitle={[lead.description, lead.count != null ? `${lead.count}${lead.capped ? '+' : ''}` : null]
            .filter(Boolean)
            .join(' · ')}
          mono
          onPress={() => {
            onPick(joinQuery(query, lead.query));
            onClose();
          }}
        />
      ))}
      {suggestions.map((s) => (
        <ListRow key={s.label} title={s.label} subtitle={s.hint} mono onPress={() => apply(s.insert)} />
      ))}
      {schema?.examples.length ? <Text variant="label">Examples</Text> : null}
      {schema?.examples.map((ex) => (
        <ListRow
          key={ex.query}
          title={ex.query}
          subtitle={ex.description}
          mono
          onPress={() => {
            onPick(joinQuery(query, ex.query));
            onClose();
          }}
        />
      ))}
      {schema?.operators?.length ? (
        <>
          <Text variant="label">Operators</Text>
          {schema.operators.map((op) => (
            <Text key={op.symbol} variant="caption" tone="muted">
              {op.symbol} · {op.description}
            </Text>
          ))}
        </>
      ) : null}
      {schema?.connectors?.length ? (
        <>
          <Text variant="label">Connectors</Text>
          {schema.connectors.map((op) => (
            <Text key={op.symbol} variant="caption" tone="muted">
              {op.symbol} · {op.description}
            </Text>
          ))}
        </>
      ) : null}
      {schema?.fields.length ? (
        <>
          <Text variant="label">Fields</Text>
          {schema.fields.map((f) => (
            <Text key={f.name} variant="caption" tone="muted">
              {f.name}
              {f.aliases.length ? ` (${f.aliases.join(', ')})` : ''} · {f.description}
              {f.values.length ? ` · ${f.values.join(', ')}` : ''}
            </Text>
          ))}
        </>
      ) : (
        <Text tone="muted">The query schema has not loaded yet.</Text>
      )}
      {schema?.flags.length ? (
        <>
          <Text variant="label">Flags</Text>
          {schema.flags.map((f) => (
            <Text key={f.value} variant="caption" tone="muted">
              is:{f.value} · {f.description}
            </Text>
          ))}
        </>
      ) : null}
    </Sheet>
  );
}
