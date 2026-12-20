import EventSource from 'react-native-sse';
import { create } from 'zustand';
import { refreshSession } from '@/api/client';
import { apiBase } from '@/api/url';
import { pairedSession } from '@/auth/pairing';
import type { ScanEvent, SSEMessage } from '@/types/api';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

type Listener = (message: SSEMessage) => void;
type CustomEvents = 'heartbeat' | 'unauthorized';

const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;
// The server beats every 30 seconds; two missed beats mean the stream is dead.
const SILENCE_MS = 65_000;
const RECENT_LIMIT = 50;

interface LiveState {
  state: ConnectionState;
  /** The latest scan events per scan id, newest first, for the live feed on a scan. */
  scanEvents: Record<string, ScanEvent[]>;
  pushScanEvent: (event: ScanEvent) => void;
  reset: () => void;
}

export const useLiveStore = create<LiveState>((set) => ({
  state: 'disconnected',
  scanEvents: {},
  pushScanEvent: (event) =>
    set((s) => ({
      scanEvents: {
        ...s.scanEvents,
        [event.scan_id]: [event, ...(s.scanEvents[event.scan_id] ?? [])].slice(0, RECENT_LIMIT),
      },
    })),
  reset: () => set({ scanEvents: {} }),
}));

export function backoffDelay(attempt: number, random = Math.random): number {
  const capped = Math.min(BASE_DELAY_MS * 2 ** Math.min(attempt, 16), MAX_DELAY_MS);
  return capped + capped * 0.2 * random();
}

class LiveClient {
  private source: EventSource<CustomEvents> | null = null;
  private activeToken: string | null = null;
  private activeServerId: string | null = null;
  /** Bumps whenever the stream is opened or dropped, so a slow refresh cannot act on a newer one. */
  private epoch = 0;
  private channels: string[] = [];
  private listeners = new Set<Listener>();
  private attempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  connect(channels: string[]): void {
    const same =
      channels.length === this.channels.length && channels.every((c) => this.channels.includes(c));
    if (same && this.source && this.activeServerId === pairedSession()?.server.id) return;
    this.channels = channels;
    this.attempts = 0;
    this.open();
  }

  disconnect(): void {
    this.epoch++;
    this.clearTimers();
    this.close();
    this.channels = [];
    this.setState('disconnected');
  }

  private open(): void {
    this.close();
    this.clearTimers();
    this.epoch++;
    const paired = pairedSession();
    if (!paired || !this.channels.length) {
      this.setState('disconnected');
      return;
    }
    const { server, tokens } = paired;
    this.setState(this.attempts ? 'reconnecting' : 'connecting');
    this.activeToken = tokens.access;
    this.activeServerId = server.id;
    const url = `${apiBase(server.url)}/events/stream?channels=${encodeURIComponent(this.channels.join(','))}`;
    const es = new EventSource<CustomEvents>(url, {
      headers: { Authorization: `Bearer ${tokens.access}` },
      pollingInterval: 0,
      timeoutBeforeConnection: 0,
    });

    es.addEventListener('open', () => {
      this.attempts = 0;
      this.setState('connected');
      this.armSilence();
    });
    es.addEventListener('heartbeat', () => this.armSilence());
    es.addEventListener('message', (event) => {
      this.armSilence();
      if (!event.data) return;
      try {
        const message = JSON.parse(event.data) as SSEMessage;
        for (const listener of this.listeners) listener(message);
      } catch {
        // A frame that is not JSON carries nothing the app shows.
      }
    });
    es.addEventListener('unauthorized', () => void this.reauthenticate());
    es.addEventListener('error', (event) => {
      const status = 'xhrStatus' in event ? event.xhrStatus : 0;
      if (status === 401 || status === 403) void this.reauthenticate();
      else this.scheduleReconnect();
    });
    this.source = es;
  }

  private async reauthenticate(): Promise<void> {
    const stale = this.activeToken ?? undefined;
    const epoch = this.epoch;
    this.close();
    const result = await refreshSession(stale);
    // The user switched server, project or account while this was refreshing.
    if (epoch !== this.epoch) return;
    if (result === 'expired') {
      this.disconnect();
      return;
    }
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    this.close();
    if (!this.channels.length || this.reconnectTimer) return;
    const delay = backoffDelay(this.attempts++);
    this.setState('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, delay);
  }

  private armSilence(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => this.scheduleReconnect(), SILENCE_MS);
  }

  private close(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = null;
    if (this.source) {
      this.source.removeAllEventListeners();
      this.source.close();
      this.source = null;
    }
    this.activeToken = null;
    this.activeServerId = null;
  }

  private clearTimers(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private setState(state: ConnectionState): void {
    if (useLiveStore.getState().state !== state) useLiveStore.setState({ state });
  }
}

export const liveClient = new LiveClient();

export const channelsFor = (projectId: string) => ['broadcast', `project:${projectId}`];
