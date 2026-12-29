import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { updatesApi } from '@/api/resources';
import { Button, Card, Sheet, Text, toast } from '@/components/ui';
import { useSessionStore } from '@/store/useSessionStore';

export function UpdateBanner() {
  const superuser = useSessionStore((s) => s.user?.is_superuser);
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const updates = useQuery({
    queryKey: ['updates'],
    queryFn: updatesApi.get,
    enabled: !!superuser,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const check = useMutation({
    mutationFn: updatesApi.check,
    onSuccess: (data) => {
      queryClient.setQueryData(['updates'], data);
      toast.success(data.behind ? `Update ${data.latest} is available` : 'This instance is current');
    },
    onError: (e) => toast.error(e),
  });

  if (!superuser || !updates.data?.behind) return null;
  const data = updates.data;
  return (
    <>
      <Card>
        <Text variant="label">Update available</Text>
        <Text tone="muted">
          Installed {data.installed}
          {data.latest ? ` · latest ${data.latest}` : ''}
          {data.security ? ' · security release' : ''}
        </Text>
        <Button title="Details" size="sm" variant="outline" onPress={() => setOpen(true)} />
      </Card>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Instance update">
        <Text>Current version {data.installed}</Text>
        <Text>Available version {data.latest ?? '—'}</Text>
        {data.command_note ? <Text tone="muted">{data.command_note}</Text> : null}
        {(data.releases ?? []).map((release) => (
          <Text key={release.tag} variant="caption" tone="muted">
            {release.version}
            {release.security ? ' · security' : ''}
            {release.notes ? ` · ${release.notes}` : ''}
          </Text>
        ))}
        <Button title="Check for updates" loading={check.isPending} onPress={() => check.mutate()} />
      </Sheet>
    </>
  );
}
