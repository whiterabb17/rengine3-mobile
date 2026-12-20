/**
 * Links that arrive from outside the app (`rengine3://...`, or a browser intent) are untrusted:
 * any app on the device can fire one. They may open a screen, but must never carry a project,
 * target, scan scope or query that the screen would then act on.
 */
const ALLOWED_ROOTS = new Set([
  '',
  'login',
  'scan',
  'target',
  'finding',
  'surface',
  'notifications',
  'whats-new',
  'exports',
  'settings',
  '(tabs)',
]);

/** The dev client launcher passes a URL of its own; the router must leave it alone. */
const DEV_CLIENT = /expo-development-client/;

export function sanitizeExternalPath(path: string): string {
  if (DEV_CLIENT.test(path)) return path;
  const withoutScheme = path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const withoutQuery = withoutScheme.split(/[?#]/)[0];
  const segments = withoutQuery.split('/').filter(Boolean);
  if (!ALLOWED_ROOTS.has(segments[0] ?? '')) return '/';
  // A `..` or encoded separator cannot be used to reach another route.
  if (segments.some((s) => s === '.' || s === '..' || /%2f|%5c/i.test(s))) return '/';
  return `/${segments.join('/')}`;
}
