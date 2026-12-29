import { filterToken } from '@/features/results/query';
import type { Dimension } from '@/config/surface';
import type { TargetType } from '@/types/api';

const CVE_ID = /^CVE-\d{4}-\d{4,7}$/i;
const HEX = /^[0-9a-f]{32,64}$/i;

export const isCve = (value: string) => CVE_ID.test(value.trim());
export const isHexHash = (value: string) => HEX.test(value.trim());

const LOOKUP: Record<TargetType, { dimension: Dimension; field: string }[]> = {
  domain: [
    { dimension: 'web_assets', field: 'host' },
    { dimension: 'endpoints', field: 'host' },
    { dimension: 'services', field: 'host' },
    { dimension: 'vulnerabilities', field: 'host' },
  ],
  url: [
    { dimension: 'endpoints', field: 'url' },
    { dimension: 'web_assets', field: 'url' },
  ],
  ip: [
    { dimension: 'ips', field: 'ip' },
    { dimension: 'services', field: 'ip' },
    { dimension: 'web_assets', field: 'ip' },
    { dimension: 'vulnerabilities', field: 'ip' },
  ],
  ip_range: [
    { dimension: 'ips', field: 'ip' },
    { dimension: 'services', field: 'ip' },
    { dimension: 'web_assets', field: 'ip' },
  ],
  asn: [
    { dimension: 'ips', field: 'asn' },
    { dimension: 'web_assets', field: 'asn' },
    { dimension: 'services', field: 'asn' },
  ],
};

export function assetLookups(value: string, type: TargetType | null | undefined) {
  if (!type) return [];
  const term = type === 'asn' ? value.trim().replace(/^as/i, '') : value.trim();
  return LOOKUP[type].map(({ dimension, field }) => ({
    dimension,
    query: filterToken(field, term),
  }));
}

export function cveLookups(value: string) {
  const id = value.trim().toUpperCase();
  return [
    { dimension: 'vulnerabilities' as const, query: `cve:${id}` },
    { dimension: 'software' as const, query: `cve:${id}` },
  ];
}

export function hashLookups(value: string) {
  const hash = value.trim().toLowerCase();
  return [
    { dimension: 'web_assets' as const, query: `content_hash:${hash}` },
    { dimension: 'web_assets' as const, query: `cert.fingerprint:${hash}` },
  ];
}

const FIELD_TOKEN = /(?:^|[\s(]|not |and |or |&& |\|\| )-?([a-z][a-z0-9_.]*)(?::|=|!=|>=|<=|>|<|~)/gi;

function knownField(schema: { fields: { name: string; aliases?: string[] }[] }, name: string): boolean {
  const key = name.toLowerCase();
  if (schema.fields.some((field) => field.name === key || (field.aliases ?? []).includes(key))) return true;
  const dot = key.indexOf('.');
  return dot > 0 && key.slice(0, dot) === 'header' && schema.fields.some((field) => field.name === 'header');
}

/** Dimensions whose grammar accepts every field in the input, most fields first. */
export function queryDimensions(
  input: string,
  schemas: Record<string, { fields: { name: string; aliases?: string[] }[] }> | undefined,
  dimensions: readonly Dimension[],
) {
  const source = input.trim();
  if (!source || !schemas) return [];
  const names = [...source.matchAll(FIELD_TOKEN)].map((match) => match[1]);
  if (!names.length) return [];
  return dimensions
    .map((dimension) => {
      const schema = schemas[dimension];
      if (!schema) return null;
      if (names.some((name) => !knownField(schema, name))) return null;
      return { dimension, fields: names.length };
    })
    .filter((match): match is { dimension: Dimension; fields: number } => !!match)
    .sort((a, b) => b.fields - a.fields);
}
