import { useQuery } from '@tanstack/react-query';
import { Building2, Check, Crosshair, Tag as TagIcon, Target as TargetIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { organizationsApi, tagsApi, targetsApi } from '@/api/resources';
import { useCurrentProject } from '@/hooks/useProject';
import { useTargetScope } from '@/hooks/useTargetScope';
import {
  describeScope,
  EMPTY_SCOPE,
  isEmptyScope,
  pickOrganization,
  pickTag,
  toggleTarget,
  type TargetScope,
} from '@/store/useScopeStore';
import { useColors } from '@/theme/ThemeProvider';
import { Button, Chip, EmptyState, ListRow, SearchBar, Sheet, Tabs, Text } from './ui';

type Pane = 'targets' | 'organizations' | 'tags';

/** Chips for the active target scope plus a picker; dashboard and surface views read it. */
export function ScopeBar() {
  const { scope, setScope } = useTargetScope();
  const [open, setOpen] = useState(false);
  const empty = isEmptyScope(scope);

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.bar}
        keyboardShouldPersistTaps="handled"
      >
        <Chip
          icon={Crosshair}
          label={empty ? 'All targets' : 'Scope'}
          selected={!empty}
          onPress={() => setOpen(true)}
          accessibilityLabel={`Scope: ${describeScope(scope)}. Change scope`}
        />
        {scope.targets.map((t) => (
          <Chip
            key={t.id}
            icon={TargetIcon}
            label={t.name}
            mono
            onRemove={() => setScope(toggleTarget(scope, t))}
          />
        ))}
        {scope.organization ? (
          <Chip
            icon={Building2}
            label={scope.organization.name}
            onRemove={() => setScope({ ...scope, organization: null })}
          />
        ) : null}
        {scope.tag ? (
          <Chip icon={TagIcon} label={scope.tag.name} onRemove={() => setScope({ ...scope, tag: null })} />
        ) : null}
      </ScrollView>
      {open ? (
        <ScopeSheet initial={scope} onClose={() => setOpen(false)} onApply={(next) => setScope(next)} />
      ) : null}
    </>
  );
}

function ScopeSheet({
  initial,
  onClose,
  onApply,
}: {
  initial: TargetScope;
  onClose: () => void;
  onApply: (scope: TargetScope) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [pane, setPane] = useState<Pane>('targets');
  const apply = () => {
    onApply(draft);
    onClose();
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Scope"
      footer={
        <View style={styles.footer}>
          <Button
            title="Clear"
            variant="outline"
            style={styles.flex}
            disabled={isEmptyScope(draft)}
            onPress={() => setDraft(EMPTY_SCOPE)}
          />
          <Button title="Apply" style={styles.flex} onPress={apply} />
        </View>
      }
    >
      <Text variant="caption" tone="muted">
        {describeScope(draft)}. Targets, organization and tag combine.
      </Text>
      <Tabs
        items={[
          { key: 'targets', label: 'Targets', count: draft.targets.length || undefined },
          { key: 'organizations', label: 'Orgs', count: draft.organization ? 1 : undefined },
          { key: 'tags', label: 'Tags', count: draft.tag ? 1 : undefined },
        ]}
        value={pane}
        onChange={setPane}
      />
      {pane === 'targets' ? <TargetPane draft={draft} onChange={setDraft} /> : null}
      {pane === 'organizations' ? <OrganizationPane draft={draft} onChange={setDraft} /> : null}
      {pane === 'tags' ? <TagPane draft={draft} onChange={setDraft} /> : null}
    </Sheet>
  );
}

interface PaneProps {
  draft: TargetScope;
  onChange: (scope: TargetScope) => void;
}

function Picked({ on }: { on: boolean }) {
  const c = useColors();
  return on ? <Check size={18} color={c.primary} /> : <View style={styles.check} />;
}

function TargetPane({ draft, onChange }: PaneProps) {
  const project = useCurrentProject();
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: ['scope-targets', project?.id, search],
    queryFn: () => targetsApi.list({ projectSlug: project!.slug, search, size: 50 }),
    enabled: !!project,
  });
  const picked = new Set(draft.targets.map((t) => t.id));
  return (
    <View style={styles.pane}>
      <SearchBar value={search} onChange={setSearch} placeholder="Find a target" mono />
      {query.isLoading ? <ActivityIndicator /> : null}
      {query.data?.items.map((t) => (
        <ListRow
          key={t.id}
          title={t.display_name || t.target_value}
          subtitle={t.display_name ? t.target_value : null}
          mono
          chevron={false}
          trailing={<Picked on={picked.has(t.id)} />}
          onPress={() => onChange(toggleTarget(draft, { id: t.id, name: t.target_value }))}
        />
      ))}
      {query.data && !query.data.items.length ? <EmptyState title="No targets match" /> : null}
    </View>
  );
}

function OrganizationPane({ draft, onChange }: PaneProps) {
  const project = useCurrentProject();
  const query = useQuery({
    queryKey: ['organizations', project?.id],
    queryFn: () => organizationsApi.list(project!.slug),
    enabled: !!project,
  });
  return (
    <View style={styles.pane}>
      {query.isLoading ? <ActivityIndicator /> : null}
      {query.data?.map((o) => (
        <ListRow
          key={o.id}
          title={o.name}
          subtitle={o.target_count != null ? `${o.target_count} targets` : null}
          chevron={false}
          trailing={<Picked on={draft.organization?.id === o.id} />}
          onPress={() => onChange(pickOrganization(draft, { id: o.id, name: o.name }))}
        />
      ))}
      {query.data && !query.data.length ? <EmptyState title="No organizations yet" /> : null}
    </View>
  );
}

function TagPane({ draft, onChange }: PaneProps) {
  const project = useCurrentProject();
  const query = useQuery({
    queryKey: ['tags', project?.id],
    queryFn: () => tagsApi.list(project!.slug),
    enabled: !!project,
  });
  return (
    <View style={styles.pane}>
      {query.isLoading ? <ActivityIndicator /> : null}
      <View style={styles.wrap}>
        {query.data?.map((t) => (
          <Chip
            key={t.id}
            label={t.name}
            dot={t.color}
            count={t.target_count ?? null}
            selected={draft.tag?.id === t.id}
            onPress={() => onChange(pickTag(draft, { id: t.id, name: t.name }))}
          />
        ))}
      </View>
      {query.data && !query.data.length ? <EmptyState title="No tags yet" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 8, paddingVertical: 4, alignItems: 'center' },
  footer: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  pane: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  check: { width: 18 },
});
