import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IntelTab, SameCheckTab } from '@/features/findings/FindingTabs';
import { Copy, ExternalLink } from 'lucide-react-native';
import { resultsApi, type ResultScope } from '@/api/resources';
import { ProjectGate } from '@/components/ProjectGate';
import { VULN_STATES, VULN_STATE_LABELS } from '@/components/ResultRows';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Screen,
  SeverityBadge,
  SkeletonList,
  Tabs,
  Text,
  toast,
} from '@/components/ui';
import { useSensitiveScreen } from '@/hooks/useSensitiveScreen';
import { useFeature } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import type { Project, Vulnerability } from '@/types/api';
import { copySensitiveText } from '@/utils/clipboard';
import { formatDateTime } from '@/utils/format';
import { openExternalUrl } from '@/utils/links';

export default function FindingScreen() {
  return <ProjectGate>{(project) => <Finding project={project} />}</ProjectGate>;
}

function Code({ value }: { value: string }) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      style={[styles.code, { backgroundColor: c.codeSurface, borderColor: c.border }]}
      contentContainerStyle={styles.codeInner}
    >
      <Text variant="mono" style={{ color: c.codeFg }} selectable>
        {value.length > 6000 ? `${value.slice(0, 6000)}\n…` : value}
      </Text>
    </ScrollView>
  );
}

function Finding({ project }: { project: Project }) {
  useSensitiveScreen();
  const c = useColors();
  const { id, scanId } = useLocalSearchParams<{ id: string; scanId?: string }>();
  const scope: ResultScope = { projectId: project.id, scanId };
  const [tab, setTab] = useState<'evidence' | 'same_check' | 'intel'>('evidence');
  const canTriage = useFeature('triage');
  const queryClient = useQueryClient();

  const finding = useQuery({
    queryKey: ['finding', project.id, id, scanId],
    queryFn: () => resultsApi.vulnerability(scope, id),
  });

  const triage = useMutation({
    mutationFn: (state: string) => resultsApi.triage(scope, finding.data!.fingerprint, state),
    onSuccess: (_r, state) => {
      queryClient.setQueryData<Vulnerability>(['finding', project.id, id, scanId], (old) =>
        old ? { ...old, state } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['results', 'vulnerabilities'] });
      toast.success(`Marked ${VULN_STATE_LABELS[state] ?? state}`);
    },
    onError: (e) => toast.error(e),
  });

  if (finding.error) return <ErrorState error={finding.error} onRetry={finding.refetch} />;
  const v = finding.data;

  return (
    <Screen scroll refreshing={finding.isRefetching} onRefresh={() => void finding.refetch()}>
      <Stack.Screen options={{ title: v?.template_name ?? 'Finding' }} />
      {!v ? (
        <SkeletonList rows={4} height={90} />
      ) : (
        <>
          <Card>
            <View style={styles.badges}>
              <SeverityBadge severity={v.severity} />
              {v.is_kev ? <Badge label="Known exploited" tone="destructive" /> : null}
              {v.is_new ? <Badge label="New" tone="info" /> : null}
              <Badge label={v.evidence} tone="outline" />
            </View>
            <Text variant="heading">{v.template_name}</Text>
            <Text variant="mono" tone="muted" selectable>
              {v.url ?? v.host ?? v.matched_at}
            </Text>
            <View style={styles.facts}>
              {v.cvss_score != null ? <Fact label="CVSS" value={v.cvss_score.toFixed(1)} /> : null}
              {v.epss_score != null ? <Fact label="EPSS" value={`${(v.epss_score * 100).toFixed(1)}%`} /> : null}
              <Fact label="Scanner" value={v.scanner} />
              <Fact label="Found" value={formatDateTime(v.discovered_at)} />
            </View>
            {v.cve_ids.length || v.cwe_ids.length ? (
              <View style={styles.badges}>
                {[...v.cve_ids, ...v.cwe_ids].map((x) => (
                  <Badge key={x} label={x} />
                ))}
              </View>
            ) : null}
            <Button
              title="Open scan"
              variant="outline"
              size="sm"
              onPress={() =>
                router.push({ pathname: '/scan/[id]', params: { id: v.scan_id, projectId: project.id } })
              }
            />
          </Card>

          {canTriage ? (
            <Card title="Triage">
              <Tabs
                items={VULN_STATES.map((s) => ({ key: s, label: VULN_STATE_LABELS[s] }))}
                value={v.state as (typeof VULN_STATES)[number]}
                onChange={(state) => state !== v.state && triage.mutate(state)}
              />
              <Text variant="caption" tone="muted">
                Triage applies to this finding on every scan of the target.
              </Text>
            </Card>
          ) : null}

          <Tabs
            items={[
              { key: 'evidence', label: 'Evidence' },
              { key: 'same_check', label: 'Same check' },
              { key: 'intel', label: 'Intel' },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'same_check' ? <SameCheckTab finding={v} scope={scope} /> : null}
          {tab === 'intel' ? <IntelTab findingId={v.id} /> : null}

          {tab === 'evidence' && v.description ? (
            <Card title="Description">
              <Text>{v.description}</Text>
            </Card>
          ) : null}
          {tab === 'evidence' && v.impact ? (
            <Card title="Impact">
              <Text>{v.impact}</Text>
            </Card>
          ) : null}
          {tab === 'evidence' && v.remediation ? (
            <Card title="Remediation">
              <Text>{v.remediation}</Text>
            </Card>
          ) : null}
          {tab === 'evidence' && v.extracted_results.length ? (
            <Card title="Extracted">
              <Code value={v.extracted_results.join('\n')} />
            </Card>
          ) : null}
          {tab === 'evidence' && v.curl_command ? (
            <Card
              title="Reproduce"
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Copy size={14} color={c.foreground} />}
                  accessibilityLabel="Copy curl command"
                  onPress={async () => {
                    await copySensitiveText(v.curl_command!);
                    toast.success('Copied. The clipboard clears in a minute.');
                  }}
                />
              }
            >
              <Code value={v.curl_command} />
            </Card>
          ) : null}
          {tab === 'evidence' && v.request ? (
            <Card title="Request">
              <Code value={v.request} />
            </Card>
          ) : null}
          {tab === 'evidence' && v.response ? (
            <Card title="Response">
              <Code value={v.response} />
            </Card>
          ) : null}
          {tab === 'evidence' && v.references.filter((ref) => /^https?:\/\//i.test(ref)).length ? (
            <Card title="References">
              {v.references
                .filter((ref) => /^https?:\/\//i.test(ref))
                .slice(0, 10)
                .map((ref) => (
                  <Button
                    key={ref}
                    title={ref.replace(/^https?:\/\//, '')}
                    variant="ghost"
                    size="sm"
                    style={styles.link}
                    icon={<ExternalLink size={14} color={c.primary} />}
                    onPress={() => void openExternalUrl(ref)}
                  />
                ))}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  fact: { gap: 2 },
  code: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, maxHeight: 280 },
  codeInner: { padding: 10 },
  link: { justifyContent: 'flex-start', alignSelf: 'stretch' },
});
