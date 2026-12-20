import type { Scan, TargetType } from '@/types/api';

const LABELS: Record<TargetType, string> = {
  domain: 'Domain',
  ip: 'IP',
  ip_range: 'IP range',
  asn: 'ASN',
  url: 'URL',
};

export function targetTypeLabel(type: TargetType | string): string {
  return LABELS[type as TargetType] ?? type;
}

export function scanTargetValue(scan: Scan): string {
  return scan.target_value ?? scan.execution_config?.target_value ?? 'Target';
}
