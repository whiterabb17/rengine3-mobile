import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { enginesApi, scansApi, targetsApi } from '@/api/resources';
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
import { useFeature } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import type { Intensity, Project, Target } from '@/types/api';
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
  children,
}: {
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          borderColor: selected ? c.primary : c.border,
          backgroundColor: pressed ? c.accent : c.card,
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
  const params = useLocalSearchParams<{ targetId?: string }>();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<Target | null>(null);
  const [search, setSearch] = useState('');
  const [engineId, setEngineId] = useState<string | null>(null);
  const [intensity, setIntensity] = useState<Intensity>('normal');

  const preset = useQuery({
    queryKey: ['target', params.targetId],
    queryFn: () => targetsApi.get(params.targetId!),
    enabled: !!params.targetId,
  });
  useEffect(() => {
    if (preset.data) setTarget(preset.data);
  }, [preset.data]);

  const targets = useQuery({
    queryKey: ['targets', project.slug, 'pick', search],
    queryFn: () => targetsApi.list({ projectSlug: project.slug, search, size: 20 }),
    enabled: !target,
  });
  const engines = useQuery({
    queryKey: ['engines', project.id],
    queryFn: () => enginesApi.list(project.id),
  });

  useEffect(() => {
    const list = engines.data;
    if (!list?.length || engineId) return;
    const recent = [...list].sort((a, b) => (b.last_used_at ?? '').localeCompare(a.last_used_at ?? ''))[0];
    setEngineId(recent.id);
    setIntensity(recent.intensity);
  }, [engines.data, engineId]);

  const launch = useMutation({
    mutationFn: () =>
      scansApi.launch(project.id, { target_ids: [target!.id], engine_id: engineId, intensity }),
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
      <Card title="Target">
        {target ? (
          <Option selected onPress={() => setTarget(null)}>
            <Text variant="mono">{target.target_value}</Text>
            <Text variant="caption" tone="muted">
              {targetTypeLabel(target.target_type)} · tap to change
            </Text>
          </Option>
        ) : (
          <>
            <SearchBar value={search} onChange={setSearch} placeholder="Find a target" />
            {targets.isLoading ? (
              <SkeletonList rows={3} height={48} />
            ) : targets.data?.items.length ? (
              targets.data.items.map((t) => (
                <Option key={t.id} selected={false} onPress={() => setTarget(t)}>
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
          </>
        )}
      </Card>

      <Card title="Engine">
        {engines.isLoading ? (
          <SkeletonList rows={3} height={48} />
        ) : (
          engines.data?.map((e) => (
            <Option
              key={e.id}
              selected={e.id === engineId}
              onPress={() => {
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
            </Option>
          ))
        )}
      </Card>

      <Card title="Intensity">
        <Tabs items={INTENSITIES} value={intensity} onChange={setIntensity} />
        <Text variant="caption" tone="muted">
          {INTENSITY_HELP[intensity]}
        </Text>
      </Card>

      <Button
        title="Start scan"
        size="lg"
        disabled={!target || !engineId}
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
