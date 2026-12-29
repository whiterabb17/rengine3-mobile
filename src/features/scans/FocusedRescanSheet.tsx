import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { scansApi } from '@/api/resources';
import { Button, Chip, Sheet, Text, toast } from '@/components/ui';
import type { RescanCreate } from '@/types/api';

interface Props {
  visible: boolean;
  onClose: () => void;
  projectId: string;
  body: RescanCreate;
}

export function FocusedRescanSheet({ visible, onClose, projectId, body }: Props) {
  const [previewed, setPreviewed] = useState(false);
  const [dimension, setDimension] = useState(body.dimension ?? 'web_assets');
  const [stages, setStages] = useState<string[]>([]);
  const schema = useQuery({
    queryKey: ['rescan-schema'],
    queryFn: scansApi.rescanSchema,
    enabled: visible,
  });

  useEffect(() => {
    if (!visible) return;
    setPreviewed(false);
    setDimension(body.dimension ?? 'web_assets');
    const spec = schema.data?.dimensions.find((d) => d.dimension === (body.dimension ?? 'web_assets'));
    setStages(spec?.default_stages ?? []);
  }, [visible, body.dimension, schema.data]);

  const locked = !!body.selection;
  const request: RescanCreate = {
    selection: body.selection,
    parent_scan_id: body.selection ? undefined : body.parent_scan_id,
    assets: body.selection ? undefined : body.assets,
    dimension: body.selection?.dimension ?? dimension,
    stages: stages.length ? stages : body.stages,
    template_ids: body.template_ids,
    context_id: body.context_id,
    intensity: body.intensity,
  };
  const preview = useQuery({
    queryKey: ['rescan-preview', projectId, request],
    queryFn: () => scansApi.rescanPreview(projectId, request),
    enabled: visible && previewed,
  });
  const launch = useMutation({
    mutationFn: () => scansApi.rescan(projectId, request),
    onSuccess: (run) => {
      toast.success(`Started ${run.scans.length} focused ${run.scans.length === 1 ? 'scan' : 'scans'}`);
      onClose();
      if (run.scans[0]) router.push(`/scan/${run.scans[0].id}`);
    },
    onError: (e) => toast.error(e),
  });

  const spec = schema.data?.dimensions.find((d) => d.dimension === dimension);

  return (
    <Sheet visible={visible} onClose={onClose} title="Focused rescan">
      <Text tone="muted">
        Re-check{' '}
        {body.selection?.picks?.length
          ? `${body.selection.picks.length} selected `
          : body.assets?.length
            ? `${body.assets.length} selected `
            : body.selection?.query
              ? 'matching '
              : ''}
        {spec?.noun_plural ?? dimension}
        {schema.data ? ` · up to ${schema.data.max_assets} assets` : ''}
      </Text>
      {locked
        ? null
        : schema.data?.dimensions.map((d) => (
            <Chip
              key={d.dimension}
              label={d.label}
              selected={dimension === d.dimension}
              onPress={() => {
                setDimension(d.dimension);
                setStages(d.default_stages);
                setPreviewed(false);
              }}
            />
          ))}
      {schema.data?.rescannable_stages.length ? <Text variant="label">Stages</Text> : null}
      {schema.data?.rescannable_stages.map((stage) => (
        <Chip
          key={stage}
          label={stage}
          selected={stages.includes(stage)}
          onPress={() => {
            setStages((prev) => (prev.includes(stage) ? prev.filter((s) => s !== stage) : [...prev, stage]));
            setPreviewed(false);
          }}
        />
      ))}
      {preview.error ? <Text tone="destructive">{preview.error instanceof Error ? preview.error.message : 'Preview failed.'}</Text> : null}
      {preview.data ? (
        <>
          <Text>
            {preview.data.asset_count} {preview.data.noun_plural} across {preview.data.target_count} targets
            {preview.data.matched ? ` · ${preview.data.matched} matched` : ''}
            {preview.data.capped ? ' (capped)' : ''}
          </Text>
          {preview.data.stage_titles.length ? (
            <Text variant="caption" tone="muted">
              {preview.data.stage_titles.join(' · ')}
            </Text>
          ) : null}
          {preview.data.targets.map((target) => (
            <Text key={target.scan_id} variant="caption" tone="muted">
              {target.target_value} · {target.count} assets
            </Text>
          ))}
        </>
      ) : (
        <Button
          title="Preview"
          variant="outline"
          loading={preview.isFetching}
          onPress={() => {
            if (body.selection && !body.selection.query && !body.selection.picks?.length) {
              toast.error('Select at least one asset to rescan.');
              return;
            }
            setPreviewed(true);
          }}
        />
      )}
      <Button
        title="Start rescan"
        loading={launch.isPending}
        disabled={!preview.data || preview.data.asset_count === 0}
        onPress={() => {
          if (!preview.data) {
            toast.show('Preview the rescan before starting it.');
            return;
          }
          launch.mutate();
        }}
      />
    </Sheet>
  );
}
