import { useQuery } from '@tanstack/react-query';
import { Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { scansApi } from '@/api/resources';
import { Badge, Button, ErrorState, Sheet, SkeletonList, Text, toast } from '@/components/ui';
import { CodeBlock, KV } from '@/features/results/detail/parts';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import type { ScanActivity, ScanCommand } from '@/types/api';
import { shareText } from '@/utils/files';
import { formatDuration, timeAgo, titleCase } from '@/utils/format';

type Tone = 'success' | 'destructive' | 'info' | 'secondary' | 'warning';

export function commandTone(command: Pick<ScanCommand, 'status' | 'return_code'>): Tone {
  const s = command.status.toLowerCase();
  if (s === 'completed' || s === 'success' || s === 'succeeded') {
    return command.return_code ? 'warning' : 'success';
  }
  if (s === 'failed' || s === 'error' || s === 'timeout') return 'destructive';
  if (s === 'running' || s === 'started') return 'info';
  return 'secondary';
}

function CommandOutput({ scanId, projectId, command }: { scanId: string; projectId: string; command: ScanCommand }) {
  const detail = useQuery({
    queryKey: ['scan-command', projectId, scanId, command.id],
    queryFn: () => scansApi.command(scanId, command.id, projectId),
  });
  if (detail.isLoading) return <SkeletonList rows={1} height={80} />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const output = detail.data?.output?.trim();
  return (
    <View style={styles.body}>
      <KV label="Exit code" value={command.return_code ?? undefined} />
      <KV label="Ran" value={formatDuration(command.duration_seconds)} />
      <KV label="Started" value={command.started_at ? timeAgo(command.started_at) : undefined} />
      {command.error ? <Text tone="destructive">{command.error}</Text> : null}
      <Text variant="label" tone="muted">
        Command
      </Text>
      <CodeBlock text={command.command} label="Command" />
      <Text variant="label" tone="muted">
        Output
      </Text>
      {output ? (
        <>
          <CodeBlock text={output} label="Output" max={6000} />
          <Button
            title="Share full output"
            variant="outline"
            size="sm"
            icon={<Share2 size={14} />}
            onPress={() =>
              shareText(`$ ${command.command}\n\n${output}\n`, `${command.tool}-${command.id.slice(0, 8)}.txt`).catch(
                (e) => toast.error(e),
              )
            }
          />
        </>
      ) : (
        <Text tone="muted">This command produced no output.</Text>
      )}
    </View>
  );
}

function CommandRow({ command, scanId, projectId }: { command: ScanCommand; scanId: string; projectId: string }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.row, { borderColor: c.border, backgroundColor: c.card }]}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.head}
      >
        <View style={styles.headText}>
          <Text variant="label">{command.tool}</Text>
          <Text variant="mono" tone="muted" numberOfLines={open ? 0 : 1}>
            {command.command}
          </Text>
        </View>
        <Badge label={titleCase(command.status)} tone={commandTone(command)} />
      </Pressable>
      {open ? <CommandOutput scanId={scanId} projectId={projectId} command={command} /> : null}
    </View>
  );
}

/** The commands one scan stage ran, with the output of each on demand. */
export function StageCommands({
  scanId,
  projectId,
  activity,
  onClose,
}: {
  scanId: string;
  projectId: string;
  activity: ScanActivity | null;
  onClose: () => void;
}) {
  const commands = useQuery({
    queryKey: ['scan-commands', projectId, scanId, activity?.id],
    queryFn: () => scansApi.commands(scanId, projectId, activity?.id),
    enabled: !!activity,
  });
  return (
    <Sheet visible={!!activity} onClose={onClose} title={activity ? activity.title || titleCase(activity.name) : ''}>
      {commands.isLoading ? <SkeletonList rows={3} height={64} /> : null}
      {commands.error ? <ErrorState error={commands.error} onRetry={commands.refetch} /> : null}
      {commands.data?.length === 0 ? <Text tone="muted">This stage ran no commands.</Text> : null}
      {commands.data?.map((cmd) => (
        <CommandRow key={cmd.id} command={cmd} scanId={scanId} projectId={projectId} />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 10, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headText: { flex: 1, gap: 2 },
  body: { gap: 6 },
});
