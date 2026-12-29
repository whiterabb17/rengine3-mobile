import type { LucideIcon } from 'lucide-react-native';
import { Bug, Globe, KeyRound, Link2, Network, Package, Server } from 'lucide-react-native';
import type { Feature } from './features';

/** The seven result dimensions of a rengine3 scan, in the web app's order. */
export const DIMENSIONS = [
  'web_assets',
  'endpoints',
  'services',
  'ips',
  'vulnerabilities',
  'software',
  'secrets',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export interface DimensionSpec {
  label: string;
  noun: string;
  icon: LucideIcon;
  feature?: Feature;
  placeholder: string;
  kinds: string[];
  countKeys: (
    | 'subdomains_found'
    | 'http_assets_found'
    | 'endpoints_found'
    | 'open_ports_found'
    | 'ips_found'
    | 'vulnerabilities_found'
    | 'secrets_found'
  )[];
}

export const DIMENSION_SPECS: Record<Dimension, DimensionSpec> = {
  web_assets: {
    label: 'Web assets',
    noun: 'web asset',
    icon: Globe,
    placeholder: 'is:live tech:nginx',
    kinds: ['hosts', 'http_assets'],
    countKeys: ['subdomains_found', 'http_assets_found'],
  },
  endpoints: {
    label: 'Endpoints',
    noun: 'endpoint',
    icon: Link2,
    placeholder: 'path:/api',
    kinds: ['endpoints'],
    countKeys: ['endpoints_found'],
  },
  services: {
    label: 'Services',
    noun: 'service',
    icon: Server,
    placeholder: 'port:22',
    kinds: ['ports'],
    countKeys: ['open_ports_found'],
  },
  ips: {
    label: 'IP addresses',
    noun: 'IP address',
    icon: Network,
    placeholder: 'asn:13335',
    kinds: ['addresses'],
    countKeys: ['ips_found'],
  },
  vulnerabilities: {
    label: 'Vulnerabilities',
    noun: 'finding',
    icon: Bug,
    placeholder: 'severity:critical is:new',
    kinds: ['vulnerabilities'],
    countKeys: ['vulnerabilities_found'],
  },
  software: {
    label: 'Software CVEs',
    noun: 'software CVE',
    icon: Package,
    placeholder: 'cve:CVE-2024-3400',
    kinds: ['http_assets', 'ports'],
    countKeys: [],
  },
  secrets: {
    label: 'Secrets',
    noun: 'secret',
    icon: KeyRound,
    placeholder: 'vendor:aws',
    kinds: ['secrets'],
    countKeys: ['secrets_found'],
  },
};

export function isDimension(value: string | undefined): value is Dimension {
  return !!value && (DIMENSIONS as readonly string[]).includes(value);
}

/** Server dimension keys that differ from the app's route names. */
export function dimensionFromServer(key: string): Dimension | null {
  const aliases: Record<string, Dimension> = {
    web_assets: 'web_assets',
    http_assets: 'web_assets',
    subdomains: 'web_assets',
    endpoints: 'endpoints',
    services: 'services',
    ports: 'services',
    ips: 'ips',
    ip_addresses: 'ips',
    vulnerabilities: 'vulnerabilities',
    software: 'software',
    secrets: 'secrets',
  };
  return aliases[key] ?? null;
}
