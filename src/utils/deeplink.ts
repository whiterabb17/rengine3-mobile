/**
 * Links that arrive from outside the app (`rengine3://...`, or a browser intent) are untrusted:
 * any app on the device can fire one. They may open a screen, but must never carry a project,
 * target, scan scope or query that the screen would then act on.
 */
const ALLOWED_ROOTS = new Set([
  '',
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
const DEV_CLIENT = /^[a-z][a-z0-9+.-]*:\/\/expo-development-client(?:[/?]|$)/i;

const isDevBuild = () => typeof __DEV__ !== 'undefined' && __DEV__;

export function sanitizeExternalPath(path: string): string {
  // Only a development build has a launcher, and only a link that is addressed to it.
  if (isDevBuild() && DEV_CLIENT.test(path)) return path;
  const withoutScheme = path.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const withoutQuery = withoutScheme.split(/[?#]/)[0];
  if (withoutQuery.includes('\\')) return '/';
  const rawSegments = withoutQuery.split('/').filter(Boolean);
  const segments: string[] = [];
  for (const raw of rawSegments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return '/';
    }
    // Decode before checking so `%2e%2e`, `%2f` or `%5c` cannot traverse out of ALLOWED_ROOTS.
    if (
      !decoded ||
      decoded === '.' ||
      decoded === '..' ||
      decoded.includes('/') ||
      decoded.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      return '/';
    }
    segments.push(encodeURIComponent(decoded));
  }
  if (!ALLOWED_ROOTS.has(segments[0] ?? '')) return '/';
  return `/${segments.join('/')}`;
}
