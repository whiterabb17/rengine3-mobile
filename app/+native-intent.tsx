import { sanitizeExternalPath } from '@/utils/deeplink';

/**
 * Runs for every link that opens the app from outside. Query parameters are dropped so a crafted
 * link cannot switch the project, scope a view or run a query; internal navigation (notification
 * taps, in-app links) does not pass through here.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return sanitizeExternalPath(path);
}
