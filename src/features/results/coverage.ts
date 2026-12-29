import type { Dimension } from '@/config/surface';
import type { CoverageRow, SecretCoverage } from '@/types/api';

export function coverageApplies(dimension: Dimension): boolean {
  return dimension === 'vulnerabilities' || dimension === 'endpoints' || dimension === 'secrets';
}

export function coverageSummary(
  dimension: Dimension,
  rows: CoverageRow[] | undefined,
  secrets: SecretCoverage | undefined,
): string | null {
  if (dimension === 'secrets') {
    if (!secrets) return null;
    if (!secrets.ran) return 'Secret mining did not run for this scope.';
    const read = secrets.documents_read;
    const total = secrets.documents_total;
    return `${secrets.secrets} secrets · ${read}/${total} documents read${secrets.partial ? ' · partial' : ''}`;
  }
  if (!rows?.length) return null;
  const failed = rows.filter((r) => r.status === 'partial' || r.status === 'failed').length;
  const scanned = rows.reduce((n, r) => n + (r.hosts_scanned ?? r.hosts_covered ?? 0), 0);
  const hosts = rows.reduce((n, r) => n + (r.hosts_total ?? 0), 0);
  const requests = rows.reduce((n, r) => n + (r.requests_sent ?? 0), 0);
  const filtered = rows.reduce((n, r) => n + (r.echo_filtered ?? 0), 0);
  const label = dimension === 'vulnerabilities' ? 'checks' : 'sources';
  return [
    `${rows.length} ${label}`,
    `${scanned}${hosts ? `/${hosts}` : ''} hosts`,
    requests ? `${requests} requests` : null,
    filtered ? `${filtered} echoed matches filtered` : null,
    failed ? `${failed} incomplete` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
