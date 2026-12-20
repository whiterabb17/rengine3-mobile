import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Download, RotateCw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import {
  BUNDLE,
  STATUS_LABELS,
  exportFilename,
  exportPollInterval,
  exportsApi,
  isLive,
  type ExportRead,
} from '@/api/exports';
import { ProjectGate } from '@/components/ProjectGate';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  Sheet,
  SkeletonList,
  Text,
  toast,
} from '@/components/ui';
import { KV } from '@/features/results/detail/parts';
import { useFeature } from '@/store/useSessionStore';
import type { Project } from '@/types/api';
import { downloadAndShare, mimeFor } from '@/utils/files';
import { formatCount, formatDateTime, titleCase } from '@/utils/format';

export default function ExportsScreen() {
  return <ProjectGate>{(project) => <Exports project={project} />}</ProjectGate>;
}

function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function tone(status: string) {
  switch (status) {
    case 'completed':
      return 'success' as const;
    case 'failed':
      return 'destructive' as const;
    case 'running':
    case 'queued':
      return 'info' as const;
    default:
      return 'secondary' as const;
  }
}

function label(row: ExportRead) {
  const what = row.dimension === BUNDLE ? 'Full bundle' : titleCase(row.dimension);
  return `${what} · ${row.dimension === BUNDLE ? 'ZIP' : row.export_format.toUpperCase()}`;
}

function Exports({ project }: { project: Project }) {
  const granted = useFeature('reporting');
  const client = useQueryClient();
  const { scanId, targetId } = useLocalSearchParams<{ scanId?: string; targetId?: string }>();
  const [openId, setOpenId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const key = ['exports', project.id, scanId ?? '', targetId ?? ''];
  const list = useQuery({
    queryKey: key,
    queryFn: () => exportsApi.list({ projectId: project.id, scanId, targetId }),
    enabled: granted,
    refetchInterval: (q) => exportPollInterval(q.state.data),
  });
  const row = list.data?.find((r) => r.id === openId) ?? null;
  const refresh = () => void client.invalidateQueries({ queryKey: ['exports', project.id] });

  const rerun = useMutation({
    mutationFn: (r: ExportRead) => exportsApi.rerun(project.id, r.id),
    onSuccess: () => {
      toast.success('Export restarted');
      setOpenId(null);
      refresh();
    },
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: (r: ExportRead) => exportsApi.remove(project.id, r.id),
    onSuccess: () => {
      toast.success('Export deleted');
      setOpenId(null);
      refresh();
    },
    onError: (e) => toast.error(e),
  });

  const download = async (r: ExportRead) => {
    setDownloading(true);
    try {
      await downloadAndShare(exportsApi.downloadPath(r.id), exportFilename(r), {
        params: { project_id: project.id },
        mimeType: mimeFor(r.dimension === BUNDLE ? 'zip' : r.export_format),
      });
    } catch (e) {
      toast.error(e);
    } finally {
      setDownloading(false);
    }
  };

  const confirmDelete = (r: ExportRead) =>
    Alert.alert('Delete this export?', 'The file is removed from the server.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(r) },
    ]);

  if (!granted) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Exports' }} />
        <EmptyState title="Exports are not available" description="Reporting is not granted to this account." />
      </Screen>
    );
  }

  return (
    <Screen scroll refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <Stack.Screen options={{ title: 'Exports' }} />
      {list.isLoading ? <SkeletonList rows={4} /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={list.refetch} /> : null}
      {list.data && !list.data.length ? (
        <EmptyState
          title="No exports yet"
          description="Export a result list from its Export button, or a whole scan from its detail screen."
        />
      ) : null}
      {list.data?.map((r) => (
        <ListRow
          key={r.id}
          title={label(r)}
          subtitle={
            r.status === 'failed'
              ? (r.error ?? 'The export failed.')
              : isLive(r.status)
                ? `${r.step || STATUS_LABELS[r.status]} · ${r.progress}%`
                : `${r.subject} · ${formatCount(r.row_count)} rows · ${bytes(r.bytes_written)}`
          }
          meta={<Badge label={STATUS_LABELS[r.status] ?? r.status} tone={tone(r.status)} />}
          onPress={() => setOpenId(r.id)}
        />
      ))}

      <Sheet
        visible={!!row}
        onClose={() => setOpenId(null)}
        title={row ? label(row) : ''}
        footer={
          row ? (
            <View style={styles.actions}>
              {row.status === 'completed' ? (
                <Button
                  title="Download and share"
                  icon={<Download size={16} />}
                  loading={downloading}
                  onPress={() => void download(row)}
                />
              ) : null}
              {!isLive(row.status) ? (
                <Button
                  title="Run again"
                  variant="outline"
                  icon={<RotateCw size={16} />}
                  loading={rerun.isPending}
                  onPress={() => rerun.mutate(row)}
                />
              ) : null}
              <Button
                title="Delete"
                variant="outline"
                icon={<Trash2 size={16} />}
                loading={remove.isPending}
                onPress={() => confirmDelete(row)}
              />
            </View>
          ) : null
        }
      >
        {row ? (
          <View style={styles.body}>
            <Badge label={STATUS_LABELS[row.status] ?? row.status} tone={tone(row.status)} />
            <KV label="Subject" value={row.subject} />
            <KV label="Query" value={row.query} mono />
            <KV label="Rows" value={`${formatCount(row.row_count)}${row.total_rows ? ` of ${formatCount(row.total_rows)}` : ''}`} />
            <KV label="Size" value={row.bytes_written ? bytes(row.bytes_written) : undefined} />
            <KV label="Created" value={formatDateTime(row.created_at)} />
            <KV label="Expires" value={row.expires_at ? formatDateTime(row.expires_at) : undefined} />
            {row.capped ? <Text tone="muted">The export hit the row limit, so some rows are left out.</Text> : null}
            {row.error ? <Text tone="destructive">{row.error}</Text> : null}
            {isLive(row.status) ? <Text tone="muted">{row.step || 'Preparing'} · {row.progress}%</Text> : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 8 },
  body: { gap: 6 },
});
