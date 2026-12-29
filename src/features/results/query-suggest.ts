import type { FacetEntry, QueryFieldSpec, QuerySchema } from '@/types/api';
import { appendToken, excludeToken, filterToken, quoteValue, tokenize } from './query';

export interface QuerySuggestion {
  label: string;
  hint: string;
  insert: string;
}

const CONNECTORS = [
  { value: 'and', hint: 'Both sides must match' },
  { value: 'or', hint: 'Either side may match' },
  { value: 'not', hint: 'Exclude what follows' },
];
const RELATIVE_DATES = [
  { value: '<24h', hint: 'Within the last day' },
  { value: '<7d', hint: 'Within the last week' },
  { value: '<30d', hint: 'Within the last month' },
  { value: '>90d', hint: 'Older than three months' },
];
const FUTURE_DATES = [
  { value: '<7d', hint: 'Inside a week' },
  { value: '<30d', hint: 'Inside a month' },
  { value: '<90d', hint: 'Inside three months' },
  { value: '>1y', hint: 'More than a year out' },
];
const NUMERIC_TEMPLATES = [
  { value: '>', hint: 'Greater than' },
  { value: '<', hint: 'Less than' },
  { value: '>=', hint: 'At least' },
  { value: '<=', hint: 'At most' },
];

function lastToken(query: string): string {
  return tokenize(query).at(-1) ?? '';
}

function fieldByName(schema: QuerySchema, name: string): QueryFieldSpec | undefined {
  const lower = name.toLowerCase();
  return schema.fields.find((f) => f.name === lower || f.aliases.includes(lower));
}

function valueOptions(
  field: QueryFieldSpec,
  schema: QuerySchema,
  facets: Record<string, FacetEntry[]> | undefined,
): { value: string; hint: string }[] {
  if (field.name === 'is') return schema.flags.map((f) => ({ value: f.value, hint: f.description }));
  const observed = field.facet ? (facets?.[field.facet] ?? []) : [];
  if (observed.length) {
    return observed.map((f) => ({
      value: f.value,
      hint: f.label !== f.value ? `${f.label} · ${f.count}` : String(f.count),
    }));
  }
  if (field.values.length) return field.values.map((v) => ({ value: v, hint: field.description }));
  if (field.type === 'date') {
    return (field.future ? FUTURE_DATES : RELATIVE_DATES).map((d) => ({ value: d.value, hint: d.hint }));
  }
  if (field.type === 'number' || field.type === 'bytes' || field.type === 'duration') {
    return NUMERIC_TEMPLATES.map((t) => ({ value: t.value, hint: t.hint }));
  }
  return [];
}

function tokenParts(token: string): { negated: boolean; field: string; op: string; prefix: string } | null {
  const negated = token.startsWith('-');
  const body = negated ? token.slice(1) : token;
  const match = body.match(/^([A-Za-z][\w.]*)(:|=|>=|<=|>|<)(.*)$/);
  if (!match) return null;
  return { negated, field: match[1], op: match[2], prefix: match[3].replace(/^"/, '') };
}

/** Field, flag, value, and connector suggestions for the token currently being typed. */
export function querySuggestions(
  schema: QuerySchema | undefined,
  query: string,
  facets?: Record<string, FacetEntry[]>,
): QuerySuggestion[] {
  if (!schema) return [];
  const token = lastToken(query);
  const parts = tokenParts(token);
  if (parts) {
    const field = fieldByName(schema, parts.field);
    if (!field) return [];
    const bare = parts.prefix.replace(/^[!><=~]+/, '');
    return valueOptions(field, schema, facets)
      .filter((o) => !bare || o.value.toLowerCase().includes(bare.toLowerCase()))
      .slice(0, 8)
      .map((option) => {
        const value = /^[!><=~]/.test(option.value) ? option.value : quoteValue(option.value);
        const insert = parts.negated
          ? excludeToken(field.name, option.value)
          : parts.op === ':'
            ? filterToken(field.name, option.value)
            : `${field.name}${parts.op}${value}`;
        return {
          label: parts.negated ? `-${field.name}:${option.value}` : `${field.name}${parts.op}${option.value}`,
          hint: option.hint,
          insert: /^[><=]/.test(option.value) ? `${parts.negated ? '-' : ''}${field.name}:${option.value}` : insert,
        };
      });
  }
  const lower = token.replace(/^-/, '').toLowerCase();
  const fields = schema.fields
    .map((f) => {
      const names = [f.name, ...f.aliases];
      const hit = names.find((n) => !lower || n.startsWith(lower));
      const loose = names.find((n) => n.includes(lower));
      const name = hit ?? (loose ? f.name : null);
      return name ? { field: f, name } : null;
    })
    .filter((v): v is { field: QueryFieldSpec; name: string } => v !== null);
  const flags = schema.flags.filter((f) => !lower || `is:${f.value}`.includes(lower) || f.value.startsWith(lower));
  const connectors = CONNECTORS.filter((c) => lower && c.value.startsWith(lower));
  return [
    ...connectors.map((c) => ({ label: c.value, hint: c.hint, insert: `${c.value} ` })),
    ...fields.slice(0, 10).map(({ field, name }) => ({
      label: `${name}:`,
      hint: field.example ? `${field.description} · ${field.example}` : field.description,
      insert: `${token.startsWith('-') ? '-' : ''}${name}:`,
    })),
    ...flags.map((f) => ({
      label: `is:${f.value}`,
      hint: f.description,
      insert: token.startsWith('-') ? `-is:${f.value}` : `is:${f.value}`,
    })),
  ];
}

/** True when the suggestion is only a prefix and the user still needs to type the rest. */
export function suggestionKeepsDraft(insert: string): boolean {
  return insert.endsWith(':') || insert.endsWith(' ') || /:(?:>=|<=|>|<)$/.test(insert);
}

/** Replace the token being typed with a suggestion. */
export function applyQuerySuggestion(query: string, insert: string): string {
  const parts = tokenize(query);
  if (parts.length) parts.pop();
  if (suggestionKeepsDraft(insert)) return `${parts.join(' ')} ${insert}`.trim();
  return appendToken(parts.join(' '), insert);
}
