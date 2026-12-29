// Query-language token editing, ported from rengine3 frontend/src/lib/utilities/scan-insights.ts
// and query-lexer.ts so chips, hides and group drill-downs write the same text the web app does.

const NEEDS_QUOTE = /[\s()"[\]:=><~]/;

export function quoted(value: string): string {
  return `"${value.replace(/[\\"]/g, '\\$&')}"`;
}

export function quoteValue(value: string): string {
  return !value || NEEDS_QUOTE.test(value) ? quoted(value) : value;
}

/** An item inside a `field:[a,b]` list: quoted when it holds anything the lexer splits on, or a comma. */
export function quoteListItem(value: string): string {
  return !value || NEEDS_QUOTE.test(value) || value.includes(',') ? quoted(value) : value;
}

export function tokenize(search: string): string[] {
  return search.match(/(?:[^\s"]+|"(?:[^"\\]|\\.)*")+/g) ?? [];
}

export function filterToken(field: string, value: string): string {
  return `${field}:${quoteValue(value)}`;
}

export function exactToken(field: string, value: string): string {
  return `${field}=${quoteValue(value)}`;
}

/** Host named by a facet or by `host=` / `host:` in the explorer query. */
export function hostFromState(state: { q: string; facets: { host?: string[] } }): string | null {
  const facet = state.facets.host?.[0];
  if (facet) return facet;
  const match = state.q.match(/(?:^|\s)host[:=]("([^"]+)"|(\S+))/);
  return match?.[2] ?? match?.[3] ?? null;
}

export function excludeToken(field: string, value: string): string {
  return `-${field}:${quoteValue(value)}`;
}

const OR_WORDS = new Set(['or', '||']);
const AND_WORDS = new Set(['and', '&&']);
const CONNECTORS = new Set([...AND_WORDS, ...OR_WORDS]);

const isConnector = (part: string | undefined) => part !== undefined && CONNECTORS.has(part.toLowerCase());

function hasTopLevelOr(parts: string[]): boolean {
  let depth = 0;
  for (const part of parts) {
    if (depth === 0 && OR_WORDS.has(part.toLowerCase())) return true;
    for (const ch of part.replace(/"[^"]*"/g, '')) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
    }
  }
  return false;
}

function clauseOf(query: string): string {
  return hasTopLevelOr(tokenize(query)) ? `(${query})` : query;
}

/** ANDs a suggested query onto the search, wrapping a top-level OR so the lead binds to all of it. */
export function joinQuery(search: string, query: string): string {
  const base = search.trim();
  const next = query.trim();
  if (!next) return search;
  if (!base) return next;
  const left = hasTopLevelOr(tokenize(base)) ? `(${base})` : base;
  return `${left} and ${clauseOf(next)}`;
}

/** True when the search already holds this suggested query as a top-level clause. */
export function holdsQuery(search: string, query: string): boolean {
  return hasToken(search, query) || hasToken(search, clauseOf(query));
}

/** ANDs a clause onto the search; an existing top-level OR is wrapped so the clause binds to all of it. */
export function appendToken(search: string, token: string): string {
  const parts = tokenize(search);
  if (!token.trim()) return search;
  if (hasTopLevelOr(parts)) return `(${parts.join(' ')}) ${token}`;
  if (parts.includes(token)) return search;
  return [...parts, token].join(' ');
}

export function appendTokens(search: string, tokens: string[]): string {
  return tokens.reduce(appendToken, search);
}

function joinTokens(parts: string[]): string {
  const joined: string[] = [];
  for (const part of parts) {
    const last = joined.at(-1);
    if (isConnector(part) && (last === undefined || isConnector(last) || last === '(')) continue;
    if (part === ')') {
      while (joined.length && isConnector(joined.at(-1))) joined.pop();
      if (joined.at(-1) === '(') {
        joined.pop();
        continue;
      }
    }
    joined.push(part);
  }
  while (joined.length && isConnector(joined.at(-1))) joined.pop();
  return joined.join(' ');
}

/** Index of the clause as a top-level conjunct, outside every OR and parenthesis. */
function clauseAt(parts: string[], clause: string[]): number {
  let depth = 0;
  for (let i = 0; i + clause.length <= parts.length; i++) {
    if (depth === 0 && clause.every((t, k) => parts[i + k] === t)) {
      const before = parts[i - 1]?.toLowerCase();
      const after = parts[i + clause.length]?.toLowerCase();
      const negated = before === 'not';
      const inOr = (before !== undefined && OR_WORDS.has(before)) || (after !== undefined && OR_WORDS.has(after));
      if (!negated && !inOr) return i;
    }
    for (const ch of parts[i].replace(/"[^"]*"/g, '')) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
    }
  }
  return -1;
}

export function hasToken(search: string, token: string): boolean {
  return clauseAt(tokenize(search), tokenize(token)) >= 0;
}

/** The search without every top-level occurrence of the clause and any connector left dangling. */
export function withoutToken(search: string, token: string): string {
  const words = tokenize(token);
  if (!words.length) return search;
  let parts = tokenize(search);
  for (let at = clauseAt(parts, words); at >= 0; at = clauseAt(parts, words)) {
    parts = [...parts.slice(0, at), ...parts.slice(at + words.length)];
  }
  return joinTokens(parts);
}

export function toggleToken(search: string, token: string): string {
  return hasToken(search, token) ? withoutToken(search, token) : appendToken(search, token);
}

export function locationTokens(host: string, path: string): string {
  return `${exactToken('host', host)} ${exactToken('path', path)}`;
}

export function locationTokensFromUrl(url: string): string | null {
  const raw = url.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!parsed.hostname) return null;
    const hasPath = /^[^/]*\/\/[^/]+\//.test(parsed.href) && parsed.pathname !== '/';
    return hasPath ? locationTokens(parsed.hostname, parsed.pathname) : exactToken('host', parsed.hostname);
  } catch {
    return null;
  }
}

export function scopedQuery(query: string, targetValue: string | null): string {
  if (!targetValue) return query;
  const anchor = `target:${quoteValue(targetValue)}`;
  const rest = query.trim();
  return rest ? `${anchor} and (${rest})` : anchor;
}

/** `-field:value` clauses that hide every selected value, de-duplicated. */
export function hideTokens(field: string, values: (string | number | null | undefined)[]): string[] {
  const seen = new Set<string>();
  for (const v of values) {
    if (v === null || v === undefined || v === '') continue;
    seen.add(excludeToken(field, String(v)));
  }
  return [...seen];
}
