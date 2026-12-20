import * as SecureStore from 'expo-secure-store';
import type { SessionTokens } from '@/api/cookies';

const key = (serverId: string) => `rengine3_tokens_${serverId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export async function loadTokens(serverId: string): Promise<SessionTokens | null> {
  const raw = await SecureStore.getItemAsync(key(serverId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionTokens;
    return parsed.access && parsed.refresh ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveTokens(serverId: string, tokens: SessionTokens): Promise<void> {
  await SecureStore.setItemAsync(key(serverId), JSON.stringify(tokens));
}

export async function clearTokens(serverId: string): Promise<void> {
  await SecureStore.deleteItemAsync(key(serverId));
}
