import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Check, ChevronsUpDown, FolderKanban } from 'lucide-react-native';
import { useProjects } from '@/hooks/useProject';
import { useActiveServer } from '@/store/useServerStore';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Sheet, Text } from './ui';

/** The header button that names the project in view and opens the project list. */
export function ProjectSwitcher() {
  const c = useColors();
  const server = useActiveServer();
  const { projects, project, choose, isLoading } = useProjects();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Switch project"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && { backgroundColor: c.accent }]}
      >
        <View style={styles.texts}>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {server?.label ?? 'reNgine'}
          </Text>
          <Text variant="label" numberOfLines={1}>
            {project?.name ?? (isLoading ? 'Loading…' : 'No project')}
          </Text>
        </View>
        <ChevronsUpDown size={14} color={c.mutedForeground} />
      </Pressable>

      <Sheet visible={open} onClose={() => setOpen(false)} title="Projects">
        {projects.length === 0 ? (
          <Text tone="muted">
            {isLoading ? 'Loading projects…' : 'This account has no projects. Ask an administrator to add you to one.'}
          </Text>
        ) : (
          projects.map((p) => {
            const active = p.id === project?.id;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  choose(p.id);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.option,
                  {
                    borderColor: active ? c.primary : c.border,
                    backgroundColor: pressed ? c.accent : c.card,
                  },
                ]}
              >
                <FolderKanban size={18} color={active ? c.primary : c.mutedForeground} />
                <View style={styles.texts}>
                  <Text variant="label">{p.name}</Text>
                  <Text variant="mono" tone="muted">
                    {p.slug}
                  </Text>
                </View>
                {active ? <Check size={18} color={c.primary} /> : null}
              </Pressable>
            );
          })
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.md,
    maxWidth: 220,
  },
  texts: { flexShrink: 1 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
