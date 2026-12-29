import { router } from 'expo-router';
import { ListRow, Sheet } from '@/components/ui';
import { useFeature } from '@/store/useSessionStore';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function QuickCreateSheet({ visible, onClose }: Props) {
  const canTarget = useFeature('targets');
  const canScan = useFeature('scans');
  const go = (path: string) => {
    onClose();
    router.push(path as never);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Create">
      {canTarget ? <ListRow title="Add target" onPress={() => go('/target/new')} /> : null}
      {canScan ? <ListRow title="Start scan" onPress={() => go('/scan/new')} /> : null}
    </Sheet>
  );
}
