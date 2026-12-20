import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { resultsApi, type ResultScope } from '@/api/resources';
import { GrantedControl } from '@/components/GrantedControl';
import { VULN_STATES, VULN_STATE_LABELS } from '@/components/ResultRows';
import { Button, Chip, Input, Sheet, Text, toast } from '@/components/ui';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import type { Vulnerability } from '@/types/api';

interface Props {
  scope: ResultScope;
  items: Vulnerability[];
  onDone: () => void;
}

/** Sets one triage state on the selected findings; the reason is saved with any state but Open. */
export function BulkTriage({ scope, items, onDone }: Props) {
  const c = useColors();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<(typeof VULN_STATES)[number]>('confirmed');
  const [reason, setReason] = useState('');
  const [wholeCheck, setWholeCheck] = useState(false);

  const fingerprints = [...new Set(items.map((i) => i.fingerprint))];
  const templates = [...new Set(items.map((i) => i.template_id))];

  const apply = useMutation({
    mutationFn: () =>
      resultsApi.bulkTriage(scope, {
        ...(wholeCheck ? { template_ids: templates } : { fingerprints }),
        state,
        reason: state === 'open' ? null : reason.trim() || null,
      }),
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: ['results'] });
      void client.invalidateQueries({ queryKey: ['finding'] });
      toast.success(
        `${result.updated} ${result.updated === 1 ? 'finding' : 'findings'} marked ${VULN_STATE_LABELS[state]}`,
      );
      setOpen(false);
      setReason('');
      onDone();
    },
    onError: (error) => toast.error(error),
  });

  return (
    <>
      <GrantedControl feature="triage">
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Triage"
          style={[styles.action, { backgroundColor: c.primary }]}
        >
          <ShieldCheck size={15} color={c.primaryForeground} />
          <Text variant="caption" weight="medium" style={{ color: c.primaryForeground }}>
            Triage
          </Text>
        </Pressable>
      </GrantedControl>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={`Triage ${items.length} ${items.length === 1 ? 'finding' : 'findings'}`}
        footer={
          <Button
            title={`Mark ${VULN_STATE_LABELS[state]}`}
            loading={apply.isPending}
            onPress={() => apply.mutate()}
          />
        }
      >
        <View style={styles.wrap}>
          {VULN_STATES.map((s) => (
            <Chip key={s} label={VULN_STATE_LABELS[s]} selected={state === s} onPress={() => setState(s)} />
          ))}
        </View>
        {state !== 'open' ? (
          <Input
            label="Reason (optional)"
            value={reason}
            onChangeText={setReason}
            multiline
            autoCapitalize="sentences"
            placeholder="Why this decision?"
            maxLength={2000}
          />
        ) : null}
        <View style={styles.wrap}>
          <Chip
            label={`Every finding of ${templates.length} ${templates.length === 1 ? 'check' : 'checks'}`}
            selected={wholeCheck}
            onPress={() => setWholeCheck(!wholeCheck)}
          />
        </View>
        <Text variant="caption" tone="muted">
          {wholeCheck
            ? 'Applies to every finding of the selected checks in this scope, not just the rows picked.'
            : `Applies to ${fingerprints.length} distinct ${fingerprints.length === 1 ? 'finding' : 'findings'} on every scan of their targets.`}
        </Text>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
