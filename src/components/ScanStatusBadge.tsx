import { Badge } from './ui';
import type { ScanActivityStatus, ScanStatus } from '@/types/api';

type Tone = 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive' | 'info';

const TONES: Record<ScanStatus | ScanActivityStatus, Tone> = {
  pending: 'outline',
  running: 'info',
  paused: 'warning',
  completed: 'success',
  success: 'success',
  partial: 'warning',
  failed: 'destructive',
  cancelled: 'secondary',
  skipped: 'secondary',
  aborted: 'secondary',
};

export function ScanStatusBadge({ status }: { status: ScanStatus | ScanActivityStatus }) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return <Badge label={label} tone={TONES[status] ?? 'secondary'} />;
}
