import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { scansApi, targetsApi } from '@/api/resources';
import { Button, Chip, ListRow, SearchBar, Sheet, Text, toast } from '@/components/ui';
import { DIMENSIONS, DIMENSION_SPECS, type Dimension } from '@/config/surface';
import { parseCommand, COMMAND_HELP } from '@/features/chrome/command-mode';
import { assetLookups, cveLookups, hashLookups, isCve, isHexHash, queryDimensions } from '@/features/chrome/lookups';
import { explorerApi } from '@/features/results/api';
import { scopedQuery } from '@/features/results/query';
import { useProjects } from '@/hooks/useProject';
import { useRecentsStore } from '@/store/useRecentsStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useFeature, useSessionStore } from '@/store/useSessionStore';
import type { Project, Scan } from '@/types/api';
import { LIVE_SCAN_STATUSES } from '@/types/api';
import type { ThemePreference } from '@/theme/ThemeProvider';
import { scanTargetValue } from '@/utils/targets';

interface Props {
  visible: boolean;
  onClose: () => void;
  project: Project;
}

const SECTIONS = [
  { label: 'Dashboard', path: '/' },
  { label: 'Targets', path: '/targets' },
  { label: 'Scans', path: '/scans' },
  { label: 'Surface', path: '/surface' },
  { label: 'Notifications', path: '/notifications' },
  { label: "What's new", path: '/whats-new' },
  { label: 'Exports', path: '/exports' },
  { label: 'Settings', path: '/more' },
] as const;

export function SearchSheet({ visible, onClose, project }: Props) {
  const [q, setQ] = useState('');
  const [pickedScan, setPickedScan] = useState<string | null>(null);
  const recents = useRecentsStore();
  const queryClient = useQueryClient();
  const { projects, choose } = useProjects();
  const setTheme = useSettingsStore((s) => s.setTheme);
  const canScan = useFeature('scans');
  const canTarget = useFeature('targets');
  const serverId = useSessionStore((s) => s.serverId);
  const command = q.trim().startsWith('>');
  const search = q.replace(/^>\s*/, '').trim();
  const pathname = usePathname();
  const routeParams = useGlobalSearchParams<{ id?: string }>();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const scanMatch = /^\/scan\/([^/?#]+)/.exec(pathname)?.[1] ?? null;
  const targetMatch = /^\/target\/([^/?#]+)/.exec(pathname)?.[1] ?? (pathname.includes('/target/') ? routeParams.id : null);
  const scanHere = scanMatch && uuid.test(scanMatch) ? scanMatch : null;
  const targetHere = targetMatch && uuid.test(targetMatch) ? targetMatch : null;
  const hereTarget = useQuery({
    queryKey: ['target', targetHere],
    queryFn: () => targetsApi.get(targetHere!),
    enabled: visible && !!targetHere && !scanHere,
  });
  const hereLabel = scanHere ? 'This run' : hereTarget.data?.target_value ?? (targetHere ? 'This target' : null);
  const openHere = (dimension: Dimension, query: string) => {
    if (scanHere) {
      go('/scan/[id]', { id: scanHere, view: dimension, q: query });
      return;
    }
    if (targetHere) {
      go('/surface/[dimension]', {
        dimension,
        targetId: targetHere,
        q: scopedQuery(query, hereTarget.data?.target_value ?? null),
      });
    }
  };
  const openProject = (dimension: Dimension, query: string) => {
    go('/surface/[dimension]', { dimension, q: query });
  };

  const targets = useQuery({
    queryKey: ['targets', 'search', project.slug, search],
    queryFn: () => targetsApi.search(search, project.slug),
    enabled: visible && !command && search.length >= 2,
  });
  const validation = useQuery({
    queryKey: ['targets', 'validate', search],
    queryFn: () => targetsApi.validate(search).catch(() => null),
    enabled: visible && !command && (canTarget || canScan) && search.length >= 2 && !/\s/.test(search),
  });
  const valid = validation.data?.valid ? validation.data : null;
  const existing = useQuery({
    queryKey: ['targets', 'search-exact', project.slug, valid?.target_value],
    queryFn: () => targetsApi.search(valid!.target_value, project.slug),
    enabled: visible && !command && !!valid?.target_value,
  });
  const existingTarget = existing.data?.find(
    (t) => t.target_value.toLowerCase() === (valid?.target_value ?? '').toLowerCase(),
  );
  const live = useQuery({
    queryKey: ['scans', project.id, 'live-command'],
    queryFn: async () => {
      const first = await scansApi.list({
        projectId: project.id,
        status: [...LIVE_SCAN_STATUSES],
        size: 100,
        includeFocused: true,
      });
      const items = [...first.items];
      for (let page = 2; page <= first.pages; page += 1) {
        items.push(
          ...(
            await scansApi.list({
              projectId: project.id,
              status: [...LIVE_SCAN_STATUSES],
              size: 100,
              page,
              includeFocused: true,
            })
          ).items,
        );
      }
      return { ...first, items };
    },
    enabled: visible && command,
  });

  const go = (path: string, params?: Record<string, string>) => {
    onClose();
    setQ('');
    setPickedScan(null);
    if (params) router.push({ pathname: path as never, params });
    else router.push(path as never);
  };

  const liveScans = live.data?.items ?? [];
  const parsed = command ? parseCommand(q) : null;
  const needsScan = parsed?.kind === 'pause' || parsed?.kind === 'resume' || parsed?.kind === 'cancel';

  const runCommand = async () => {
    const next = parseCommand(q);
    if (!next) {
      toast.show('Unknown command. Try start scan, add target, pause, or scans.');
      return;
    }
    try {
      if (next.kind === 'start-scan') {
        if (!canScan) return toast.show('Scanning is not granted.');
        return go('/scan/new');
      }
      if (next.kind === 'add-target') {
        if (!canTarget) return toast.show('Adding targets is not granted.');
        return go('/target/new');
      }
      if (next.kind === 'navigate' && next.path) return go(next.path);
      if (next.kind === 'switch-theme') {
        const preference = (['system', 'light', 'dark'] as ThemePreference[]).includes(next.argument as ThemePreference)
          ? (next.argument as ThemePreference)
          : useSettingsStore.getState().theme === 'dark'
            ? 'light'
            : 'dark';
        setTheme(preference);
        onClose();
        return;
      }
      if (next.kind === 'switch-project') {
        const hit = projects.find(
          (p) => p.name.toLowerCase().includes(next.argument.toLowerCase()) || p.slug === next.argument,
        );
        if (!hit) return toast.show('No matching project.');
        choose(hit.id);
        onClose();
        return;
      }
      if (!canScan) return toast.show('Scanning is not granted.');
      const scans =
        live.data?.items ??
        (await live.refetch()).data?.items ??
        [];
      if (next.kind === 'cancel-all') {
        const result = await scansApi.cancelAll(project.id);
        void queryClient.invalidateQueries({ queryKey: ['scans'] });
        toast.success(`Cancelled ${result.cancelled} scans`);
        onClose();
        return;
      }
      const eligible =
        next.kind === 'pause'
          ? scans.filter((s) => s.status === 'running')
          : next.kind === 'resume'
            ? scans.filter((s) => s.status === 'paused')
            : scans;
      const current = (eligible.find((s) => s.id === pickedScan) ?? (eligible.length === 1 ? eligible[0] : undefined)) as
        | Scan
        | undefined;
      if (!current) {
        return toast.show(eligible.length ? 'Pick a live scan below, then run the command again.' : 'No matching live scan.');
      }
      if (next.kind === 'pause') await scansApi.pause(current.id, project.id);
      if (next.kind === 'resume') await scansApi.resume(current.id, project.id);
      if (next.kind === 'cancel') await scansApi.cancel(current.id, project.id);
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success(`Scan ${next.kind}`);
      onClose();
      router.push(`/scan/${current.id}`);
    } catch (e) {
      toast.error(e);
    }
  };

  const dimensionJumps = useMemo(() => {
    if (search.length < 2) return [];
    return DIMENSIONS.filter((d) => DIMENSION_SPECS[d].label.toLowerCase().includes(search.toLowerCase()));
  }, [search]);
  const lookups = useMemo(() => {
    if (!search) return [];
    if (isCve(search)) return cveLookups(search);
    if (isHexHash(search)) return hashLookups(search);
    return assetLookups(valid?.target_value ?? search, valid?.target_type);
  }, [search, valid?.target_type, valid?.target_value]);
  const schemas = useQuery({
    queryKey: ['surface-schemas', serverId],
    queryFn: explorerApi.schemas,
    enabled: visible && !command,
    staleTime: 10 * 60_000,
  });
  const queryMatches = useMemo(
    () => queryDimensions(search, schemas.data, DIMENSIONS),
    [search, schemas.data],
  );

  const sectionJumps = useMemo(() => {
    if (!search) return SECTIONS;
    return SECTIONS.filter((s) => s.label.toLowerCase().includes(search.toLowerCase()));
  }, [search]);

  return (
    <Sheet visible={visible} onClose={onClose} title={command ? 'Command' : 'Search'}>
      <SearchBar
        value={q}
        onChange={setQ}
        placeholder="Search targets, or type > for commands"
        submitOnly={command}
      />
      {command ? (
        <>
          <Text variant="caption" tone="muted">
            Commands: {COMMAND_HELP.join(' · ')}
          </Text>
          {needsScan
            ? liveScans.map((scan) => (
                <ListRow
                  key={scan.id}
                  title={scanTargetValue(scan)}
                  subtitle={`${scan.status} · ${scan.engine_name}`}
                  selected={pickedScan === scan.id}
                  onPress={() => setPickedScan(scan.id)}
                />
              ))
            : null}
          <Button title="Run command" onPress={() => void runCommand()} />
        </>
      ) : (
        <>
          {recents.targets.length ? (
            <View style={{ gap: 6 }}>
              <Text variant="caption" tone="muted">
                Recent targets
              </Text>
              {recents.targets.map((t) => (
                <ListRow key={t.id} title={t.value} mono onPress={() => go(`/target/${t.id}`)} />
              ))}
            </View>
          ) : null}
          {recents.scans?.length ? (
            <View style={{ gap: 6 }}>
              <Text variant="caption" tone="muted">
                Recent scans
              </Text>
              {recents.scans.map((scan) => (
                <ListRow key={scan.id} title={scan.value} mono onPress={() => go(`/scan/${scan.id}`)} />
              ))}
            </View>
          ) : null}
          {recents.queries.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {recents.queries.map((item) => (
                <Chip
                  key={`${item.dimension}:${item.q}`}
                  label={item.q}
                  mono
                  onPress={() => go(`/surface/${item.dimension}?q=${encodeURIComponent(item.q)}`)}
                />
              ))}
            </View>
          ) : null}
          {targets.data?.map((t) => (
            <ListRow
              key={t.id}
              title={t.target_value}
              mono
              onPress={() => {
                recents.rememberTarget({ id: t.id, value: t.target_value });
                go(`/target/${t.id}`);
              }}
            />
          ))}
          {lookups.map((lookup) => (
            <ListRow
              key={`${lookup.dimension}:${lookup.query}`}
              title={DIMENSION_SPECS[lookup.dimension].label}
              subtitle={lookup.query}
              onPress={() => openProject(lookup.dimension, lookup.query)}
            />
          ))}
          {valid && canScan ? (
            <ListRow
              title="Start scan"
              subtitle={valid.target_value}
              onPress={() => {
                if (existing.isLoading) {
                  toast.show('Looking up this target.');
                  return;
                }
                const targetId = valid.target_id ?? existingTarget?.id;
                if (targetId) {
                  go('/scan/new', { targetId });
                  return;
                }
                if (!canTarget) {
                  toast.show('Add this target before starting a scan.');
                  return;
                }
                go('/target/new', { value: valid.target_value });
              }}
            />
          ) : null}
          {valid && canTarget && !valid.target_id && !existingTarget ? (
            <ListRow
              title="Add target"
              subtitle={valid.target_value}
              onPress={() => go('/target/new', { value: valid.target_value })}
            />
          ) : null}
          {validation.data && !validation.data.valid && validation.data.error ? (
            <Text tone="muted">{validation.data.error}</Text>
          ) : null}
          {queryMatches.map((match) => (
            <View key={`query-${match.dimension}`} style={{ gap: 4 }}>
              {hereLabel ? (
                <ListRow
                  title={`Search ${DIMENSION_SPECS[match.dimension].label}`}
                  subtitle={hereLabel}
                  onPress={() => openHere(match.dimension, search)}
                />
              ) : null}
              <ListRow
                title={`Search ${DIMENSION_SPECS[match.dimension].label}`}
                subtitle={project.name}
                onPress={() => openProject(match.dimension, search)}
              />
            </View>
          ))}
          {search && !queryMatches.length
            ? DIMENSIONS.map((d) => (
                <ListRow
                  key={d}
                  title={`Search ${DIMENSION_SPECS[d as Dimension].label}`}
                  subtitle={search}
                  onPress={() => go(`/surface/${d}?q=${encodeURIComponent(search)}`)}
                />
              ))
            : null}
          {dimensionJumps.map((d) => (
            <ListRow
              key={`dim-${d}`}
              title={`Open ${DIMENSION_SPECS[d].label}`}
              onPress={() => go(`/surface/${d}`)}
            />
          ))}
          {sectionJumps.map((s) => (
            <ListRow key={s.path} title={s.label} onPress={() => go(s.path)} />
          ))}
        </>
      )}
    </Sheet>
  );
}
