import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BUNDLE,
  EXPORT_FORMATS,
  FORMAT_LABELS,
  exportsApi,
  type ExportFormat,
} from '@/api/exports';
import { Button, Chip, Sheet, Text, toast } from '@/components/ui';
import { buildExport } from './build';

interface Props {
  visible: boolean;
  onClose: () => void;
  projectId: string;
  /** A result dimension, or `bundle` for every dimension of the scan as a zip. */
  dimension: string;
  /** What is being exported, in words: "web assets in this scan". */
  subject: string;
  scanId?: string | null;
  targetId?: string | null;
  /** The filter the list is showing. */
  filters?: Record<string, unknown>;
  /** Only these rows, when some are selected. */
  ids?: string[];
  /** The list is narrowed by a project scope the export cannot take. */
  scopeNote?: boolean;
}

export function CreateExportSheet({
  visible,
  onClose,
  projectId,
  dimension,
  subject,
  scanId,
  targetId,
  filters,
  ids,
  scopeNote,
}: Props) {
  const client = useQueryClient();
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [evidence, setEvidence] = useState(false);
  const [widenOk, setWidenOk] = useState(false);
  const bundle = dimension === BUNDLE;
  const hasEvidence = bundle || dimension === 'vulnerabilities';

  const create = useMutation({
    mutationFn: () => exportsApi.create(projectId, buildExport({ dimension, format, evidence, scanId, targetId, filters, ids })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['exports', projectId] });
      toast.success('Export started');
      onClose();
      router.push({ pathname: '/exports', params: { projectId } });
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Export"
      footer={
        <Button
          title="Create export"
          loading={create.isPending}
          disabled={!!scopeNote && !widenOk}
          onPress={() => create.mutate()}
        />
      }
    >
      <Text>
        {ids?.length ? `${ids.length} selected ` : 'All '}
        {subject}
        {bundle ? ' as one zip with a file per dimension' : ''}.
      </Text>
      {scopeNote ? (
        <>
          <Text variant="caption" tone="warning">
            The target scope on screen does not apply to exports. This export covers everything the list matches
            across the whole project, which is more than you are looking at now.
          </Text>
          <View style={styles.wrap}>
            <Chip label="Export the whole project" selected={widenOk} onPress={() => setWidenOk(!widenOk)} />
          </View>
        </>
      ) : null}
      {!bundle ? (
        <View style={styles.wrap}>
          {EXPORT_FORMATS.map((f) => (
            <Chip key={f} label={FORMAT_LABELS[f]} selected={format === f} onPress={() => setFormat(f)} />
          ))}
        </View>
      ) : null}
      {hasEvidence ? (
        <>
          <View style={styles.wrap}>
            <Chip label="Include evidence" selected={evidence} onPress={() => setEvidence(!evidence)} />
          </View>
          <Text variant="caption" tone="muted">
            Evidence adds the request and response that proved each finding.
          </Text>
        </>
      ) : null}
      <Text variant="caption" tone="muted">
        Exports are prepared on the server and kept for a limited time. Find them under Exports.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
