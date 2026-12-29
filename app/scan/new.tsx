import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { contextsApi, enginesApi, scansApi, targetsApi } from '@/api/resources';
import { credentialLaunchRefusal, launchLocked } from '@/features/scans/launch';
import { useFeature, useSessionStore } from '@/store/useSessionStore';
import { ProjectGate } from '@/components/ProjectGate';
import { RequireFeature } from '@/components/RequireFeature';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  SearchBar,
  SkeletonList,
  Tabs,
  Text,
  toast,
} from '@/components/ui';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import type { Intensity, Project, ScanPreview, Target } from '@/types/api';
import { targetTypeLabel } from '@/utils/targets';

const INTENSITIES = [
  { key: 'passive', label: 'Passive' },
  { key: 'normal', label: 'Normal' },
  { key: 'aggressive', label: 'Aggressive' },
] as const;

const INTENSITY_HELP: Record<Intensity, string> = {
  passive: 'Public sources only. No request reaches the target.',
  normal: 'Default rates for every tool.',
  aggressive: 'Higher rates and concurrency.',
};

export default function NewScanScreen() {
  return (
    <RequireFeature feature="scans">
      <ProjectGate>{(project) => <NewScan project={project} />}</ProjectGate>
    </RequireFeature>
  );
}

function Option({
  selected,
  onPress,
  disabled,
  children,
}: {
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          borderColor: selected ? c.primary : c.border,
          backgroundColor: pressed ? c.accent : c.card,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
    >
      <View style={styles.flex}>{children}</View>
      {selected ? <Check size={18} color={c.primary} /> : null}
    </Pressable>
  );
}

function NewScan({ project }: { project: Project }) {
  const canAddTarget = useFeature('targets');
  const user = useSessionStore((s) => s.user);
  const params = useLocalSearchParams<{
    targetId?: string;
    targetIds?: string;
    engineId?: string;
    contextId?: string;
    intensity?: string;
  }>();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Target[]>([]);
  const [search, setSearch] = useState('');
  const [engineId, setEngineId] = useState<string | null>(null);
  const [contextId, setContextId] = useState<string | null>(null);
  const [intensity, setIntensity] = useState<Intensity>('normal');
  const [preview, setPreview] = useState<ScanPreview[] | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [contextRestored, setContextRestored] = useState(!params.contextId);

  const presetIds = (params.targetIds ?? params.targetId ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const preset = useQuery({
    queryKey: ['targets', 'preset', presetIds.join(',')],
    queryFn: async () => Promise.all(presetIds.map((id) => targetsApi.get(id))),
    enabled: presetIds.length > 0,
  });
  useEffect(() => {
    if (preset.data?.length) setPicked(preset.data);
  }, [preset.data]);
  useEffect(() => {
    if (!picked.length || !engineId) {
      setPreview(null);
      setPreviewing(false);
      return;
    }
    let cancelled = false;
    setPreview(null);
    setPreviewing(true);
    const timer = setTimeout(() => {
      void Promise.all(
        picked.map((t) =>
          scansApi.preview(project.id, {
            target_id: t.id,
            engine_id: engineId,
            context_id: contextId,
            intensity,
          }),
        ),
      )
        .then((rows) => {
          if (!cancelled) setPreview(rows);
        })
        .catch((e) => {
          if (!cancelled) {
            setPreview(null);
            toast.error(e);
          }
        })
        .finally(() => {
          if (!cancelled) setPreviewing(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [engineId, contextId, intensity, picked, project.id]);

  const targets = useQuery({
    queryKey: ['targets', project.slug, 'pick', search],
    queryFn: () => targetsApi.list({ projectSlug: project.slug, search, size: 20 }),
    enabled: true,
  });
  const engines = useQuery({
    queryKey: ['engines', project.id],
    queryFn: () => enginesApi.list(project.id),
  });
  const contexts = useQuery({
    queryKey: ['contexts', project.id],
    queryFn: () => contextsApi.list(project.id),
  });

  useEffect(() => {
    const list = engines.data;
    if (!list?.length || engineId) return;
    const restored = params.engineId ? list.find((e) => e.id === params.engineId && !launchLocked(e, user)) : undefined;
    if (restored) {
      setEngineId(restored.id);
      const requested = params.intensity;
      setIntensity(
        requested === 'passive' || requested === 'normal' || requested === 'aggressive'
          ? requested
          : restored.intensity,
      );
      return;
    }
    const recent = [...list]
      .filter((engine) => !launchLocked(engine, user))
      .sort((a, b) => (b.last_used_at ?? '').localeCompare(a.last_used_at ?? ''))[0];
    if (!recent) return;
    setEngineId(recent.id);
    const requested = params.intensity;
    setIntensity(
      requested === 'passive' || requested === 'normal' || requested === 'aggressive' ? requested : recent.intensity,
    );
  }, [engines.data, engineId, params.engineId, params.intensity, user]);

  useEffect(() => {
    if (contextRestored || !params.contextId || !contexts.data) return;
    const restored = contexts.data.find((ctx) => ctx.id === params.contextId);
    if (restored && !launchLocked(restored, user)) setContextId(restored.id);
    setContextRestored(true);
  }, [contexts.data, contextRestored, params.contextId, user]);

  const launch = useMutation({
    mutationFn: () =>
      scansApi.launch(project.id, {
        target_ids: picked.map((t) => t.id),
        engine_id: engineId,
        context_id: contextId,
        intensity,
      }),
    onSuccess: (scans) => {
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success('Scan started');
      if (scans[0]) router.replace(`/scan/${scans[0].id}`);
      else router.back();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Screen scroll>
      <Card title="Targets">
        {picked.map((t) => (
          <Option key={t.id} selected onPress={() => setPicked((prev) => prev.filter((x) => x.id !== t.id))}>
            <Text variant="mono">{t.target_value}</Text>
            <Text variant="caption" tone="muted">
              {targetTypeLabel(t.target_type)} · tap to remove
            </Text>
          </Option>
        ))}
        <SearchBar value={search} onChange={setSearch} placeholder="Find a target" />
        {targets.isLoading ? (
          <SkeletonList rows={3} height={48} />
        ) : targets.data?.items.length ? (
          targets.data.items
            .filter((t) => !picked.some((p) => p.id === t.id))
            .map((t) => (
              <Option key={t.id} selected={false} onPress={() => setPicked((prev) => [...prev, t])}>
                <Text variant="mono">{t.target_value}</Text>
                <Text variant="caption" tone="muted">
                  {targetTypeLabel(t.target_type)}
                </Text>
              </Option>
            ))
        ) : (
          <EmptyState
            title="No targets"
            actionLabel={canAddTarget ? 'Add a target' : undefined}
            onAction={() => router.replace('/target/new')}
          />
        )}
      </Card>

      <Card title="Engine">
        {engines.isLoading ? (
          <SkeletonList rows={3} height={48} />
        ) : (
          engines.data?.map((e) => {
            const locked = launchLocked(e, user);
            return (
              <Option
                key={e.id}
                selected={e.id === engineId}
                disabled={locked}
                onPress={() => {
                  if (locked) return;
                  setEngineId(e.id);
                  setIntensity(e.intensity);
                }}
              >
                <View style={styles.engineHead}>
                  <Text variant="label">{e.name}</Text>
                  {e.builtin ? <Badge label="Built-in" tone="outline" /> : null}
                </View>
                {e.description ? (
                  <Text variant="caption" tone="muted" numberOfLines={2}>
                    {e.description}
                  </Text>
                ) : null}
                {locked ? <Text variant="caption" tone="muted">{credentialLaunchRefusal('Engine', e.name)}</Text> : null}
              </Option>
            );
          })
        )}
      </Card>

      <Card title="Context">
        <Option selected={!contextId} onPress={() => setContextId(null)}>
          <Text variant="label">Engine default</Text>
        </Option>
        {contexts.data?.map((ctx) => {
          const locked = launchLocked(ctx, user);
          return (
            <Option key={ctx.id} selected={ctx.id === contextId} disabled={locked} onPress={() => !locked && setContextId(ctx.id)}>
              <Text variant="label">{ctx.name}</Text>
              <Text variant="caption" tone="muted">
                {ctx.auth_summary}
                {ctx.proxy_id ? ' · proxy' : ''}
              </Text>
              {locked ? <Text variant="caption" tone="muted">{credentialLaunchRefusal('Context', ctx.name)}</Text> : null}
            </Option>
          );
        })}
      </Card>

      <Card title="Intensity">
        <Tabs items={INTENSITIES} value={intensity} onChange={setIntensity} />
        <Text variant="caption" tone="muted">
          {INTENSITY_HELP[intensity]}
        </Text>
      </Card>

      {previewing ? <Text tone="muted">Loading preview…</Text> : null}
      {preview ? (
        preview.map((item) => (
          <Card key={item.target_id} title={`Preview · ${item.target_value}`}>
            <Text>
              {item.engine_name}
              {item.context_name ? ` · ${item.context_name}` : ''}
            </Text>
            {item.summary.estimated_duration_human ? (
              <Text tone="muted">{item.summary.estimated_duration_human}</Text>
            ) : null}
            {item.summary.auth_summary ? <Text tone="muted">{item.summary.auth_summary}</Text> : null}
            {item.summary.rate_summary ? <Text tone="muted">{item.summary.rate_summary}</Text> : null}
            {item.summary.http_protocol ? <Text tone="muted">HTTP {item.summary.http_protocol}</Text> : null}
            {item.summary.follow_redirects != null ? (
              <Text tone="muted">{item.summary.follow_redirects ? 'Follows redirects' : 'Does not follow redirects'}</Text>
            ) : null}
            {item.summary.proxy_name ? <Text tone="muted">Proxy {item.summary.proxy_name}</Text> : null}
            {item.summary.seed_count != null ? <Text tone="muted">{item.summary.seed_count} seeds</Text> : null}
            {item.summary.thread_multiplier != null || item.summary.timeout_multiplier != null ? (
              <Text tone="muted">
                Threads ×{item.summary.thread_multiplier ?? 1} · timeouts ×{item.summary.timeout_multiplier ?? 1}
              </Text>
            ) : null}
            {item.summary.custom_header_names?.length ? (
              <Text tone="muted">Headers {item.summary.custom_header_names.join(', ')}</Text>
            ) : null}
            {item.summary.included_subdomains?.length ? (
              <Text tone="muted">Included {item.summary.included_subdomains.join(', ')}</Text>
            ) : null}
            {item.summary.excluded_subdomains_count || item.summary.excluded_paths_count || item.summary.excluded_ips_count ? (
              <Text tone="muted">
                Excluded {item.summary.excluded_subdomains_count ?? 0} subdomains · {item.summary.excluded_paths_count ?? 0} paths ·{' '}
                {item.summary.excluded_ips_count ?? 0} IPs
              </Text>
            ) : null}
            {item.summary.excluded_subdomains?.length ? (
              <Text variant="caption" tone="muted">
                {item.summary.excluded_subdomains.join(', ')}
              </Text>
            ) : null}
            {item.summary.excluded_paths?.length ? (
              <Text variant="caption" tone="muted">
                {item.summary.excluded_paths.join(', ')}
              </Text>
            ) : null}
            {item.summary.excluded_ips?.length ? (
              <Text variant="caption" tone="muted">
                {item.summary.excluded_ips.join(', ')}
              </Text>
            ) : null}
            {item.phases.map((phase) => {
              const tools = phase.tools.filter((t) => t.status !== 'skipped_not_applicable');
              return (
                <Text key={phase.phase} variant="caption" tone="muted">
                  {phase.label}:{' '}
                  {tools
                    .map((t) =>
                      t.status === 'will_run'
                        ? t.label
                        : `${t.label} (${t.reason || t.status.replace(/^skipped_/, '').replace(/_/g, ' ')})`,
                    )
                    .join(', ') || 'no tools'}
                </Text>
              );
            })}
            {item.warnings.map((w) => (
              <Text key={w} tone="muted">
                {w}
              </Text>
            ))}
          </Card>
        ))
      ) : null}

      <Button
        title={picked.length > 1 ? `Start ${picked.length} scans` : 'Start scan'}
        size="lg"
        disabled={!picked.length || !engineId || !preview || previewing}
        loading={launch.isPending}
        onPress={() => launch.mutate()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  flex: { flex: 1, gap: 2 },
  engineHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
