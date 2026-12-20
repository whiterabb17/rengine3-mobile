import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { whatsNewApi } from '@/api/resources';
import { ProjectGate } from '@/components/ProjectGate';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SeverityBadge,
  SkeletonList,
  Tabs,
  Text,
  toast,
} from '@/components/ui';
import { SEVERITIES } from '@/theme/tokens';
import type { NewGroup, NewItem, Project } from '@/types/api';
import { formatDateTime, timeAgo } from '@/utils/format';

type WindowKey = 'seen' | '24h' | '7d' | '30d';

const WINDOWS: { key: WindowKey; label: string }[] = [
  { key: 'seen', label: 'Since last visit' },
  { key: '24h', label: '24h' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
];

const KIND_LABELS: Record<string, string> = {
  finding: 'Findings',
  program: 'Programs',
  scope: 'Scope',
  out_of_scope: 'Out of scope',
  bounty_table: 'Bounty table',
  rules: 'Rules',
  cert_host: 'Certificate hosts',
  target: 'Targets',
};

export default function WhatsNewScreen() {
  return <ProjectGate>{(project) => <Feed project={project} />}</ProjectGate>;
}

function Feed({ project }: { project: Project }) {
  const [range, setRange] = useState<WindowKey>('seen');
  const queryClient = useQueryClient();
  const feed = useQuery({
    queryKey: ['whats-new', 'feed', project.id, range],
    queryFn: () => whatsNewApi.feed(project.id, range === 'seen' ? undefined : range),
  });
  const caughtUp = useMutation({
    mutationFn: () => whatsNewApi.caughtUp(project.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['whats-new'] });
      toast.success('Marked as seen');
    },
    onError: (e) => toast.error(e),
  });

  const data = feed.data;

  return (
    <Screen scroll refreshing={feed.isRefetching} onRefresh={() => void feed.refetch()}>
      <Stack.Screen options={{ title: "What's new" }} />
      <Tabs items={WINDOWS} value={range} onChange={setRange} />
      {feed.error ? <ErrorState error={feed.error} onRetry={feed.refetch} /> : null}
      {feed.isLoading ? <SkeletonList rows={4} height={110} /> : null}
      {data ? (
        <>
          <View style={styles.summary}>
            <Text variant="caption" tone="muted" style={styles.flex}>
              {data.events} change{data.events === 1 ? '' : 's'} since {formatDateTime(data.since)}
              {data.truncated ? ' (showing the most recent)' : ''}
            </Text>
            {range === 'seen' && data.events > 0 ? (
              <Button
                size="sm"
                variant="outline"
                title="Caught up"
                loading={caughtUp.isPending}
                onPress={() => caughtUp.mutate()}
              />
            ) : null}
          </View>
          {data.groups.length === 0 ? (
            <EmptyState title="Nothing new" description="Changes from scans and programs appear here." />
          ) : (
            data.groups.map((group) => <GroupCard key={group.id} group={group} />)
          )}
        </>
      ) : null}
    </Screen>
  );
}

function GroupCard({ group }: { group: NewGroup }) {
  const severities = SEVERITIES.filter((s) => group.severities[s]);
  return (
    <Card
      title={group.subject.label}
      action={group.scan_status ? <ScanStatusBadge status={group.scan_status} /> : null}
      onPress={
        group.scan_id
          ? () => router.push(`/scan/${group.scan_id}`)
          : group.subject.target_id
            ? () => router.push(`/target/${group.subject.target_id}`)
            : undefined
      }
    >
      <View style={styles.row}>
        <Text variant="caption" tone="muted">
          {timeAgo(group.at)}
        </Text>
        {severities.map((s) => (
          <SeverityBadge key={s} severity={s} count={group.severities[s]} />
        ))}
      </View>
      {group.sections.map((section) => (
        <View key={section.kind} style={styles.section}>
          <Text variant="label">
            {KIND_LABELS[section.kind] ?? section.kind} · {section.total}
          </Text>
          {section.items.slice(0, 5).map((item) => (
            <ItemRow key={item.id} item={item} />
          ))}
          {section.total > 5 ? (
            <Text variant="caption" tone="muted">
              +{section.total - Math.min(section.items.length, 5)} more
            </Text>
          ) : null}
        </View>
      ))}
      {group.more ? (
        <Text variant="caption" tone="muted">
          {group.more} more change{group.more === 1 ? '' : 's'}
        </Text>
      ) : null}
    </Card>
  );
}

function ItemRow({ item }: { item: NewItem }) {
  const isSeverity = (SEVERITIES as readonly string[]).includes(item.tone);
  return (
    <ListRow
      chevron={false}
      mono={item.kind !== 'finding'}
      title={item.title ?? item.value}
      subtitle={item.title ? item.value : item.detail}
      meta={
        isSeverity ? (
          <SeverityBadge severity={item.tone} />
        ) : item.status ? (
          <Badge label={String(item.status)} tone="outline" />
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  section: { gap: 6 },
});
