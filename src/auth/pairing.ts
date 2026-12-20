import { isHttps } from '@/api/url';
import { isRequestBlockedByTransition } from '@/auth/sessionFlags';
import { isSessionEnding } from '@/auth/tokenStore';
import { activeServer, type Server } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import type { SessionTokens } from '@/api/cookies';

/** Plain http is reachable only for servers the user explicitly allowed it for. */
export function transportAllowed(server: Pick<Server, 'url' | 'allowHttp'>): boolean {
  return isHttps(server.url) || !!server.allowHttp;
}

/**
 * The active server together with the tokens that belong to it. While servers are being switched
 * or a session is tearing down, a token must never leave the app, so anything that sends
 * credentials asks here first.
 */
export function pairedSession(): { server: Server; tokens: SessionTokens } | null {
  const server = activeServer();
  const { serverId, tokens } = useSessionStore.getState();
  if (!server || !tokens || serverId !== server.id || !transportAllowed(server)) return null;
  if (isSessionEnding(server.id) || isRequestBlockedByTransition(server.id)) return null;
  return { server, tokens };
}
