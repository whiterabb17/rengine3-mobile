import { parseCommand } from '@/features/chrome/command-mode';
import { coverageApplies, coverageSummary } from '@/features/results/coverage';
import { COMPARE_TAB_ALL, compareDetailReason, compareParams, rowsParams } from '@/features/compare/query';
import { hostFromState } from '@/features/results/query';
import type { ExplorerState } from '@/features/results/dimensions';
import { parseScanQuery } from '@/features/scans/scan-query';
import type { ComparableRun, Scan } from '@/types/api';

const explorer = (q: string, facets: Record<string, string[]> = {}): ExplorerState => ({
  q,
  facets,
  sort: 'name',
  order: 'asc',
  review: 'all',
  hideStatic: false,
  hideRootOnly: false,
  probed: null,
  includeInfo: false,
});

const scan = (over: Partial<Scan> = {}): Scan =>
  ({
    id: 's1',
    status: 'completed',
    staged: true,
    is_first_scan: false,
    scope: 'full',
    started_at: '2026-12-02T00:00:00Z',
    created_at: '2026-12-02T00:00:00Z',
    ...over,
  }) as Scan;

const run = (over: Partial<ComparableRun> = {}): ComparableRun => ({
  scan_id: 's0',
  engine_name: 'Full',
  status: 'completed',
  scope: 'full',
  started_at: '2026-12-01T00:00:00Z',
  duration_seconds: 10,
  counts: {},
  dimensions: [],
  comparable: true,
  reason: '',
  ...over,
});

describe('scan query', () => {
  it('reads status, engine, tag, severity, and flags', () => {
    const parsed = parseScanQuery('status:running engine:full tag:prod severity:high is:partial is:added');
    expect(parsed.error).toBeNull();
    expect(parsed.statuses).toEqual(['running']);
    expect(parsed.engines).toEqual(['full']);
    expect(parsed.tags).toEqual(['prod']);
    expect(parsed.severities).toEqual(['high']);
    expect(parsed.flags).toEqual({ partial: true, added: true });
  });

  it('treats a bare word and target: as search text', () => {
    expect(parseScanQuery('example.com').search).toBe('example.com');
    expect(parseScanQuery('target:shop.example').search).toBe('shop.example');
  });

  it('rejects an unknown status', () => {
    expect(parseScanQuery('status:queued').error).toMatch(/Unknown status/);
  });
});

describe('command mode', () => {
  it('parses Phase 1 commands and skips Ask', () => {
    expect(parseCommand('> start scan')?.kind).toBe('start-scan');
    expect(parseCommand('> add target')?.kind).toBe('add-target');
    expect(parseCommand('> pause')?.kind).toBe('pause');
    expect(parseCommand('> cancel all')?.kind).toBe('cancel-all');
    expect(parseCommand('> theme dark')).toEqual({ kind: 'switch-theme', argument: 'dark' });
    expect(parseCommand('> project Lab')?.kind).toBe('switch-project');
    expect(parseCommand('> scans')).toMatchObject({ kind: 'navigate', path: '/scans' });
    expect(parseCommand('> ask what is exposed')).toBeNull();
  });
});

describe('coverage helpers', () => {
  it('applies only to the three coverage dimensions', () => {
    expect(coverageApplies('vulnerabilities')).toBe(true);
    expect(coverageApplies('web_assets')).toBe(false);
  });

  it('summarizes secret mining and incomplete checks', () => {
    expect(
      coverageSummary('secrets', undefined, {
        ran: true,
        partial: true,
        scans: 1,
        documents_total: 10,
        documents_read: 8,
        secrets: 3,
        exposed: 1,
        rows: [],
      }),
    ).toBe('3 secrets · 8/10 documents read · partial');
    expect(
      coverageSummary(
        'vulnerabilities',
        [
          { id: 'a', status: 'success', hosts_scanned: 4, hosts_total: 4 },
          { id: 'b', status: 'failed', hosts_scanned: 1, hosts_total: 4 },
        ],
        undefined,
      ),
    ).toBe('2 checks · 5/8 hosts · 1 incomplete');
  });
});

describe('compare all tab', () => {
  it('always names a dimension for the rows endpoint', () => {
    const pair = compareParams('p', 's1', 's0');
    expect(rowsParams(pair, 'ips', 'changed', 1).dimension).toBe('ips');
    expect(COMPARE_TAB_ALL).toBe('all');
  });
});

describe('host tree entry', () => {
  it('reads exact host tokens used by Show in structure', () => {
    expect(hostFromState(explorer('host=shop.example path=/login'))).toBe('shop.example');
    expect(hostFromState(explorer('host:"api.example.com"'))).toBe('api.example.com');
    expect(hostFromState(explorer('host:legacy.example'))).toBe('legacy.example');
  });
});

describe('scan detail compare', () => {
  it('refuses a focused run with no earlier focused run', () => {
    expect(
      compareDetailReason(scan({ scope: 'focused' }), [run({ scope: 'full', comparable: false, reason: 'scope' })]),
    ).toMatch(/focused run/);
  });

  it('allows compare when an earlier same-scope run is comparable', () => {
    expect(compareDetailReason(scan({ scope: 'focused' }), [run({ scope: 'focused' })])).toBe('');
  });
});
