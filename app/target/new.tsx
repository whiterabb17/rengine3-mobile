import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { targetsApi } from '@/api/resources';
import { ProjectGate } from '@/components/ProjectGate';
import { RequireFeature } from '@/components/RequireFeature';
import { Badge, Button, Card, Input, Screen, Text, toast } from '@/components/ui';
import { useColors } from '@/theme/ThemeProvider';
import type { Project, TargetValidation } from '@/types/api';
import { targetTypeLabel } from '@/utils/targets';

export default function NewTargetScreen() {
  return (
    <RequireFeature feature="targets">
      <ProjectGate>{(project) => <NewTarget project={project} />}</ProjectGate>
    </RequireFeature>
  );
}

const splitList = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

function NewTarget({ project }: { project: Project }) {
  const c = useColors();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ value?: string }>();
  const [value, setValue] = useState(params.value ?? '');
  const [name, setName] = useState('');
  const [tags, setTags] = useState('');
  const [scanAfter, setScanAfter] = useState(true);
  const [check, setCheck] = useState<TargetValidation | null>(null);

  useEffect(() => {
    const trimmed = value.trim();
    setCheck(null);
    if (!trimmed) return;
    const timer = setTimeout(() => {
      targetsApi
        .validate(trimmed)
        .then(setCheck)
        .catch(() => setCheck(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [value]);

  const create = useMutation({
    mutationFn: () =>
      targetsApi.create({
        target_value: value.trim(),
        project_slug: project.slug,
        display_name: name.trim() || null,
        tag_names: splitList(tags),
      }),
    onSuccess: (target) => {
      void queryClient.invalidateQueries({ queryKey: ['targets'] });
      toast.success(`Added ${target.target_value}`);
      if (scanAfter) {
        router.replace({ pathname: '/scan/new', params: { targetId: target.id } });
      } else {
        router.replace(`/target/${target.id}`);
      }
    },
    onError: (e) => toast.error(e),
  });

  const exists = !!check?.target_id;
  const invalid = check ? !check.valid : false;

  return (
    <Screen scroll>
      <Card>
        <Input
          label="Target"
          placeholder="example.com, 10.0.0.0/24, AS13335 or a URL"
          value={value}
          onChangeText={setValue}
          mono
          autoFocus
          error={invalid ? (check?.error ?? 'Not a valid target.') : exists ? 'This target already exists.' : null}
        />
        {check?.valid && check.target_type ? (
          <Badge label={targetTypeLabel(check.target_type)} tone="success" />
        ) : null}
        <Input label="Display name" placeholder="Optional" value={name} onChangeText={setName} />
        <Input
          label="Tags"
          placeholder="Comma separated, optional"
          value={tags}
          onChangeText={setTags}
        />
        <View style={styles.switchRow}>
          <Text style={styles.flex}>Start a scan after adding</Text>
          <Switch
            value={scanAfter}
            onValueChange={setScanAfter}
            trackColor={{ true: c.primary, false: c.muted }}
            thumbColor={c.background}
          />
        </View>
        <Button
          title="Add target"
          size="lg"
          loading={create.isPending}
          disabled={!value.trim() || invalid}
          onPress={() => create.mutate()}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
