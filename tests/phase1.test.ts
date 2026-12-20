import { BUNDLE, exportFilename, exportPollInterval, isLive } from '@/api/exports';
import {
  COMPARE_PAGE_SIZE,
  compareParams,
  defaultVerb,
  nextRowsPage,
  orderDimensions,
  rowsParams,
} from '@/features/compare/query';
import { buildExport } from '@/features/exports/build';
import { facetClause, filterBody, initialState, toggleFacet } from '@/features/results/dimensions';
import {
  appendToken,
  appendTokens,
  excludeToken,
  filterToken,
  hasToken,
  hideTokens,
  toggleToken,
  withoutToken,
} from '@/features/results/query';
import {
  isFeatureRefusal,
  isProjectLost,
  notGranted,
  refusalFor,
  refusalReload,
} from '@/config/features';
import {
  EMPTY_SCOPE,
  describeScope,
  isEmptyScope,
  pickOrganization,
  pickTag,
  scopeParams,
  scopeSignature,
  toggleTarget,
} from '@/store/useScopeStore';
import type { DimensionDelta } from '@/types/api';

describe('query tokens', () => {
  it('appends a clause once and quotes awkward values', () => {
    expect(appendToken('status:200', 'port:443')).toBe('status:200 port:443');
    expect(appendToken('port:443', 'port:443')).toBe('port:443');
    expect(appendToken('', 'tech:"Apache httpd"')).toBe('tech:"Apache httpd"');
  });

  it('wraps a top-level OR so the new clause binds to all of it', () => {
    expect(appendToken('a:1 or b:2', 'c:3')).toBe('(a:1 or b:2) c:3');
    expect(appendToken('(a:1 or b:2)', 'c:3')).toBe('(a:1 or b:2) c:3');
  });

  it('removes a clause and the connector it leaves dangling', () => {
    expect(withoutToken('a:1 b:2', 'a:1')).toBe('b:2');
    expect(withoutToken('a:1 and b:2', 'a:1')).toBe('b:2');
    expect(withoutToken('a:1 and b:2', 'b:2')).toBe('a:1');
  });

  it('leaves a clause that sits inside an OR alone', () => {
    expect(hasToken('a:1 or b:2', 'a:1')).toBe(false);
    expect(withoutToken('a:1 or b:2', 'a:1')).toBe('a:1 or b:2');
  });

  it('toggles a clause on and off', () => {
    const on = toggleToken('status:200', 'port:443');
    expect(on).toBe('status:200 port:443');
    expect(toggleToken(on, 'port:443')).toBe('status:200');
  });

  it('quotes filter values and list items the way the server lexer needs', () => {
    expect(filterToken('tech', 'Google Tag Manager')).toBe('tech:"Google Tag Manager"');
    expect(filterToken('ip', '2001:db8::1')).toBe('ip:"2001:db8::1"');
    expect(facetClause('software', ['nginx'])).toBe('software:nginx');
    expect(facetClause('software', ['nginx', 'foo(bar)', 'a,b'])).toBe('software:[nginx,"foo(bar)","a,b"]');
  });

  it('filters the software facet on the software field', () => {
    const state = toggleFacet('software', initialState('software'), 'product', 'Apache HTTP Server');
    expect(filterBody('software', state).q).toBe('software:"Apache HTTP Server"');
  });

  it('builds de-duplicated hide tokens', () => {
    expect(hideTokens('host', ['a.com', 'a.com', null, 'b com'])).toEqual([
      excludeToken('host', 'a.com'),
      '-host:"b com"',
    ]);
    expect(appendTokens('', hideTokens('port', [80, 443]))).toBe('-port:80 -port:443');
  });
});

describe('target scope', () => {
  const a = { id: 'a', name: 'alpha.com' };
  const b = { id: 'b', name: 'beta.com' };

  it('toggles targets and treats nothing as empty', () => {
    const one = toggleTarget(EMPTY_SCOPE, a);
    expect(one.targets).toEqual([a]);
    expect(isEmptyScope(toggleTarget(one, a))).toBe(true);
  });

  it('writes the target_filter parameters', () => {
    const scope = toggleTarget(toggleTarget(EMPTY_SCOPE, a), b);
    expect(scopeParams(scope)).toEqual({ target_id: ['a', 'b'] });
    expect(scopeParams(pickTag(EMPTY_SCOPE, { id: 't', name: 'prod' }))).toEqual({ tag_id: 't' });
    expect(scopeParams(pickOrganization(EMPTY_SCOPE, { id: 'o', name: 'Acme' }))).toEqual({ organization_id: 'o' });
    expect(scopeParams(null)).toEqual({});
  });

  it('picking the current organization or tag clears it', () => {
    const org = { id: 'o', name: 'Acme' };
    expect(pickOrganization(pickOrganization(EMPTY_SCOPE, org), org).organization).toBeNull();
    const tag = { id: 't', name: 'prod' };
    expect(pickTag(pickTag(EMPTY_SCOPE, tag), tag).tag).toBeNull();
  });

  it('gives the same signature whatever order targets were picked in', () => {
    const ab = toggleTarget(toggleTarget(EMPTY_SCOPE, a), b);
    const ba = toggleTarget(toggleTarget(EMPTY_SCOPE, b), a);
    expect(scopeSignature(ab)).toBe(scopeSignature(ba));
    expect(scopeSignature(EMPTY_SCOPE)).toBe('all');
    expect(scopeSignature(ab)).not.toBe(scopeSignature(EMPTY_SCOPE));
  });

  it('describes the scope in words', () => {
    expect(describeScope(EMPTY_SCOPE)).toBe('All targets');
    expect(describeScope(toggleTarget(EMPTY_SCOPE, a))).toBe('alpha.com');
    expect(describeScope(toggleTarget(toggleTarget(EMPTY_SCOPE, a), b))).toBe('2 targets');
  });
});

describe('feature gates', () => {
  it('reads only the effective features the server computed', () => {
    const user = { effective_features: ['scans'] };
    expect(refusalFor(user, 'scans')).toBeNull();
    expect(refusalFor(user, 'reporting')).toBe(notGranted('Reporting'));
    expect(refusalFor(null, 'scans')).toBe(notGranted('Scanning'));
  });

  it('recognizes the server refusal and a lost project', () => {
    expect(isFeatureRefusal(403, notGranted('Reporting'))).toBe(true);
    expect(isFeatureRefusal(403, 'Forbidden')).toBe(false);
    expect(isFeatureRefusal(401, notGranted('Reporting'))).toBe(false);
    expect(isProjectLost(404, 'Project not found.')).toBe(true);
    expect(isProjectLost(404, 'Scan not found.')).toBe(false);
  });

  it('reloads the account once per distinct refusal', async () => {
    const reload = jest.fn(async () => undefined);
    const gate = refusalReload(reload);
    await gate.refused(notGranted('Reporting'));
    expect(gate.refused(notGranted('Reporting'))).toBeNull();
    await gate.refused(notGranted('Triage'));
    expect(reload).toHaveBeenCalledTimes(2);
    gate.reset();
    await gate.refused(notGranted('Reporting'));
    expect(reload).toHaveBeenCalledTimes(3);
  });
});

const delta = (over: Partial<DimensionDelta>): DimensionDelta => ({
  dimension: 'web_assets',
  label: 'Web assets',
  noun: 'asset',
  noun_plural: 'assets',
  verdict: {
    dimension: 'web_assets',
    comparability: 'like_for_like',
    covered_baseline: true,
    covered_current: true,
    compared: true,
    confirmed: true,
    note: '',
  },
  total_baseline: 0,
  total_current: 0,
  appeared: 0,
  changed: 0,
  disappeared: 0,
  unconfirmed: 0,
  unchanged: 0,
  intel_moved: 0,
  ...over,
});

describe('compare queries', () => {
  it('names the pair and omits an unset baseline', () => {
    expect(compareParams('p', 's1')).toEqual({ project_id: 'p', current: 's1', baseline: undefined });
    expect(compareParams('p', 's1', 's0').baseline).toBe('s0');
  });

  it('asks for one verb and one page of a dimension', () => {
    const pair = compareParams('p', 's1', 's0');
    expect(rowsParams(pair, 'endpoints', 'changed', 2)).toEqual({
      project_id: 'p',
      current: 's1',
      baseline: 's0',
      dimension: 'endpoints',
      verb: ['changed'],
      page: 2,
      size: COMPARE_PAGE_SIZE,
    });
  });

  it('pages until every row has loaded', () => {
    expect(nextRowsPage({ page: 1, size: 50, total: 120 })).toBe(2);
    expect(nextRowsPage({ page: 3, size: 50, total: 120 })).toBeUndefined();
    expect(nextRowsPage({ page: 1, size: 50, total: 50 })).toBeUndefined();
  });

  it('opens a dimension on a verb that has rows, and the busiest dimension first', () => {
    expect(defaultVerb(delta({ changed: 3, disappeared: 1 }))).toBe('changed');
    expect(defaultVerb(delta({ unchanged: 40 }))).toBe('appeared');
    const quiet = delta({ dimension: 'ips' });
    const busy = delta({ dimension: 'secrets', appeared: 4 });
    expect(orderDimensions([quiet, busy]).map((d) => d.dimension)).toEqual(['secrets', 'ips']);
  });
});

describe('exports', () => {
  it('polls only while an export is being written', () => {
    expect(exportPollInterval(undefined)).toBe(false);
    expect(exportPollInterval([{ status: 'completed' }, { status: 'failed' }])).toBe(false);
    expect(exportPollInterval([{ status: 'completed' }, { status: 'running' }])).toBe(2000);
    expect(exportPollInterval([{ status: 'queued' }], 500)).toBe(500);
    expect(isLive('expired')).toBe(false);
  });

  it('names the file from the server or from the row', () => {
    const row = { filename: null, dimension: 'secrets', export_format: 'json' as const, id: 'abcdef123456' };
    expect(exportFilename(row)).toBe('secrets-abcdef12.json');
    expect(exportFilename({ ...row, dimension: BUNDLE })).toBe('bundle-abcdef12.zip');
    expect(exportFilename({ ...row, filename: 'x.csv' })).toBe('x.csv');
  });

  it('builds the request, keeping filters and selected ids for a dimension only', () => {
    const body = buildExport({
      dimension: 'endpoints',
      format: 'csv',
      evidence: false,
      scanId: 's',
      filters: { q: 'status:200' },
      ids: ['1', '2'],
    });
    expect(body).toEqual({
      dimension: 'endpoints',
      export_format: 'csv',
      scan_id: 's',
      target_id: null,
      filters: { q: 'status:200', ids: ['1', '2'] },
      include_evidence: false,
    });
    expect(buildExport({ dimension: BUNDLE, format: 'json', evidence: true, scanId: 's', filters: { q: 'x' } }).filters).toEqual({});
  });
});
