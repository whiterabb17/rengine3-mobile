import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { toast } from '@/components/ui';
import { useCurrentProject } from '@/hooks/useProject';
import { useSessionStore } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import type { ScanEvent } from '@/types/api';
import { channelsFor, liveClient, useLiveStore } from './events';

const SCAN_DONE = new Set([
  'scan_completed',
  'scan_failed',
  'scan_cancelled',
  'scan_paused',
  'scan_resumed',
  'scan_started',
]);

/** Keeps the event stream open while the app is in the foreground and folds events into the cache. */
export function useLiveEvents(): void {
  const queryClient = useQueryClient();
  const project = useCurrentProject();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const enabled = useSettingsStore((s) => s.liveUpdates);
  const projectId = project?.id;

  useEffect(() => {
    if (!signedIn || !enabled || !projectId) {
      liveClient.disconnect();
      return;
    }
    const channels = channelsFor(projectId);
    if (AppState.currentState === 'active') liveClient.connect(channels);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') liveClient.connect(channels);
      else liveClient.disconnect();
    });
    return () => {
      sub.remove();
      liveClient.disconnect();
    };
  }, [signedIn, enabled, projectId]);

  useEffect(
    () =>
      liveClient.subscribe((message) => {
        if (message.type === 'scan') {
          const event = message.data as unknown as ScanEvent;
          if (!event?.scan_id) return;
          useLiveStore.getState().pushScanEvent(event);
          queryClient.invalidateQueries({ queryKey: ['scan', event.scan_id] });
          queryClient.invalidateQueries({ queryKey: ['scan-activities', event.scan_id] });
          if (SCAN_DONE.has(event.kind)) {
            queryClient.invalidateQueries({ queryKey: ['scans'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          }
        } else if (message.type === 'notification') {
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          const title = typeof message.data?.title === 'string' ? message.data.title : null;
          if (title) toast.show(title);
        } else if (message.type === 'activity') {
          queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          queryClient.invalidateQueries({ queryKey: ['whats-new'] });
        }
      }),
    [queryClient],
  );
}
