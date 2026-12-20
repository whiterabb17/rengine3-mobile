import { isHttps } from '@/api/url';
import { activeServer, type Server } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import type { SessionTokens } from '@/api/cookies';

/** Plain http is reachable only for servers the user explicitly allowed it for. */
export function transportAllowed(server: Pick<Server, 'url' | 'allowHttp'>): boolean {
  return isHttps(server.url) || !!server.allowHttp;
}

/**
 * The active server together with the tokens that belong to it. While servers are being switched
 * the active id and the session move at different moments; a token must never be paired with a
 * server it was not issued by, so anything that sends credentials asks here first.
 */
export function pairedSession(): { server: Server; tokens: SessionTokens } | null {
  const server = activeServer();
  const { serverId, tokens } = useSessionStore.getState();
  if (!server || !tokens || serverId !== server.id || !transportAllowed(server)) return null;
  return { server, tokens };
}
