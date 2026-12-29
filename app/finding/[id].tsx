import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IntelTab, SameCheckTab } from '@/features/findings/FindingTabs';
import { Copy, ExternalLink } from 'lucide-react-native';
import { resultsApi, type ResultScope } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { exactToken, filterToken, locationTokensFromUrl } from '@/features/results/query';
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
import { useFindingNav } from '@/features/results/findingNav';
import { pickSelection, rescanSeed } from '@/features/results/rescan';
import { FocusedRescanSheet } from '@/features/scans/FocusedRescanSheet';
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
  const [rescanOpen, setRescanOpen] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const canTriage = useFeature('triage');
  const canScan = useFeature('scans');
  const queryClient = useQueryClient();

  const finding = useQuery({
    queryKey: ['finding', project.id, id, scanId],
    queryFn: () => resultsApi.vulnerability(scope, id),
  });
  const navEntries = useFindingNav((s) => s.entries);
  const navIds = navEntries.map((entry) => entry.id);
  const navIndex = navIds.indexOf(id);
  const step = (delta: number) => {
    const next = navEntries[navIndex + delta];
    if (!next) return;
    router.replace({
      pathname: '/finding/[id]',
      params: { id: next.id, scanId: next.scanId ?? scanId, projectId: project.id },
    });
  };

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
              {v.kev_ransomware ? <Badge label="Ransomware" tone="destructive" /> : null}
              {v.is_new ? <Badge label="New" tone="info" /> : null}
              <Badge label={v.evidence} tone="outline" />
            </View>
            <Text variant="heading">{v.template_name}</Text>
            <Text variant="mono" tone="muted" selectable>
              {v.url ?? v.host ?? v.matched_at}
            </Text>
            <View style={styles.facts}>
              {v.cvss_score != null ? <Fact label="CVSS" value={v.cvss_score.toFixed(1)} /> : null}
              {v.epss_score != null ? (
                <Fact
                  label="EPSS"
                  value={`${(v.epss_score * 100).toFixed(1)}%${
                    v.epss_percentile != null ? ` · ${(v.epss_percentile * 100).toFixed(0)}th` : ''
                  }`}
                />
              ) : null}
              {v.cvss_metrics ? <Fact label="CVSS vector" value={v.cvss_metrics} /> : null}
              {v.kev_due_date ? <Fact label="KEV due" value={v.kev_due_date} /> : null}
              {v.reason ? <Fact label="Reason" value={v.reason} /> : null}
              {v.matcher_name ? <Fact label="Matched on" value={v.matcher_name} /> : null}
              {v.extractor_name ? <Fact label="Extractor" value={v.extractor_name} /> : null}
              <Fact label="Matched at" value={v.matched_at} />
              {v.host_count != null ? <Fact label="Hosts" value={String(v.host_count)} /> : null}
              {v.replays ? <Fact label="Replays" value={String(v.replays)} /> : null}
              {v.poc_count ? <Fact label="Exploits" value={`${v.poc_count} published`} /> : null}
              {v.exploit_score ? <Fact label="Rank" value={`${v.exploit_score} / 100`} /> : null}
              {v.hackerone_reports ? <Fact label="HackerOne reports" value={String(v.hackerone_reports)} /> : null}
              {v.cpe ? <Fact label="CPE" value={v.cpe} /> : null}
              <Fact label="Scanner" value={v.scanner} />
              <Fact label="Found" value={formatDateTime(v.discovered_at)} />
              {v.observed_at ? <Fact label="Observed" value={formatDateTime(v.observed_at)} /> : null}
            </View>
            {v.cve_ids.length || v.cwe_ids.length ? (
              <View style={styles.badges}>
                {[...v.cve_ids, ...v.cwe_ids].map((x) => (
                  <Badge key={x} label={x} />
                ))}
              </View>
            ) : null}
            {v.url && /^https?:\/\//i.test(v.matched_at || v.url) ? (
              <Button
                title="Open location"
                variant="outline"
                size="sm"
                icon={<ExternalLink size={16} color={c.foreground} />}
                onPress={() => void openExternalUrl(v.matched_at || v.url!)}
              />
            ) : null}
            <Button
              title="Open scan"
              variant="outline"
              size="sm"
              onPress={() =>
                router.push({ pathname: '/scan/[id]', params: { id: v.scan_id, projectId: project.id } })
              }
            />
            {canScan && rescanSeed('vulnerabilities', v as unknown as Record<string, unknown>) ? (
              <Button title="Focused rescan" variant="outline" size="sm" onPress={() => setRescanOpen(true)} />
            ) : null}
            {v.host ? (
              <Button
                title="Show in host structure"
                variant="outline"
                size="sm"
                onPress={() => {
                  const host = v.host;
                  if (!host) return;
                  router.push({
                    pathname: '/scan/[id]',
                    params: {
                      id: v.scan_id,
                      projectId: project.id,
                      view: 'endpoints',
                      mode: 'tree',
                      q: locationTokensFromUrl(v.matched_at || v.url || '') || filterToken('host', host),
                    },
                  });
                }}
              />
            ) : null}
            {v.host ? (
              <Button
                title="Filter to this host"
                variant="outline"
                size="sm"
                onPress={() => {
                  const host = v.host;
                  if (!host) return;
                  router.push({
                    pathname: '/surface/[dimension]',
                    params: {
                      dimension: 'vulnerabilities',
                      scanId: v.scan_id,
                      projectId: project.id,
                      q: exactToken('host', host),
                    },
                  });
                }}
              />
            ) : null}
            <Button
              title="All findings from this check"
              variant="outline"
              size="sm"
              onPress={() =>
                router.push({
                  pathname: '/surface/[dimension]',
                  params: {
                    dimension: 'vulnerabilities',
                    scanId: v.scan_id,
                    projectId: project.id,
                    q: exactToken('template', v.template_id),
                  },
                })
              }
            />
            {navIndex >= 0 ? (
              <View style={styles.facts}>
                <Button title="Previous" size="sm" variant="outline" disabled={navIndex <= 0} onPress={() => step(-1)} />
                <Text variant="caption" tone="muted">
                  {navIndex + 1} / {navIds.length}
                </Text>
                <Button
                  title="Next"
                  size="sm"
                  variant="outline"
                  disabled={navIndex >= navIds.length - 1}
                  onPress={() => step(1)}
                />
              </View>
            ) : null}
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

          {tab === 'evidence' && (v.asset || v.host) ? (
            <Card title="Asset">
              {v.asset?.screenshot_path ? (
                <>
                  <AuthedImage
                    path={v.asset.screenshot_path}
                    style={{ height: 140 }}
                    onPress={() => setShot(v.asset!.screenshot_path!)}
                  />
                  <ImageViewer path={shot} title={v.host ?? 'Finding'} onClose={() => setShot(null)} />
                </>
              ) : null}
              {v.host ? <Text variant="mono">{v.host}</Text> : null}
              {v.asset?.status_code != null ? <Text>HTTP {v.asset.status_code}</Text> : null}
              {v.asset?.title ? <Text tone="muted">{v.asset.title}</Text> : null}
              {v.asset?.webserver ? <Text variant="caption" tone="muted">{v.asset.webserver}</Text> : null}
              {v.ip || v.asset?.ip ? <Text variant="mono">{v.ip ?? v.asset?.ip}</Text> : null}
              {v.asset?.asn ? (
                <Text variant="caption" tone="muted">
                  AS{v.asset.asn}
                  {v.asset.asn_org ? ` · ${v.asset.asn_org}` : ''}
                  {v.asset.country ? ` · ${v.asset.country}` : ''}
                </Text>
              ) : null}
              {v.asset?.is_cdn || v.asset?.waf ? (
                <Text variant="caption" tone="muted">
                  {[v.asset.is_cdn ? v.asset.cdn_name ?? 'CDN' : null, v.asset.waf ? `WAF ${v.asset.waf}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
              {v.asset?.tech?.length ? <Text variant="caption" tone="muted">{v.asset.tech.join(', ')}</Text> : null}
              {[
                v.asset?.open_ports != null ? `${v.asset.open_ports} ports` : null,
                v.asset?.endpoints != null ? `${v.asset.endpoints} endpoints` : null,
                v.asset?.software_cves != null ? `${v.asset.software_cves} software CVEs` : null,
                v.asset?.names_on_ip != null ? `${v.asset.names_on_ip} names on IP` : null,
              ]
                .filter(Boolean)
                .length ? (
                <Text variant="caption" tone="muted">
                  {[
                    v.asset?.open_ports != null ? `${v.asset.open_ports} ports` : null,
                    v.asset?.endpoints != null ? `${v.asset.endpoints} endpoints` : null,
                    v.asset?.software_cves != null ? `${v.asset.software_cves} software CVEs` : null,
                    v.asset?.names_on_ip != null ? `${v.asset.names_on_ip} names on IP` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
              {v.host_findings && Object.keys(v.host_findings).length ? (
                <Text variant="caption" tone="muted">
                  Other findings on this host:{' '}
                  {Object.entries(v.host_findings)
                    .map(([severity, count]) => `${count} ${severity}`)
                    .join(' · ')}
                </Text>
              ) : null}
              {v.authors?.length ? <Text variant="caption" tone="muted">Authors: {v.authors.join(', ')}</Text> : null}
              {v.tags?.length ? <Text variant="caption" tone="muted">Tags: {v.tags.join(', ')}</Text> : null}
            </Card>
          ) : null}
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
          {tab === 'evidence' && v.values_masked ? (
            <Text tone="muted">Secret values in this finding are withheld.</Text>
          ) : null}
          {tab === 'evidence' && v.interaction && Object.keys(v.interaction).length ? (
            <Card title="Out-of-band callback">
              {Object.entries({
                protocol: 'Channel',
                'remote-address': 'Source',
                timestamp: 'Received',
                'full-id': 'Callback host',
                'unique-id': 'Callback host',
                'q-type': 'Record',
              }).map(([key, label]) => {
                const raw = v.interaction?.[key];
                if (raw == null || raw === '') return null;
                const value = key === 'timestamp' ? formatDateTime(String(raw)) : String(raw);
                return (
                  <Text key={key} variant="caption">
                    {label}: {value}
                  </Text>
                );
              })}
              {typeof v.interaction['raw-request'] === 'string' && v.interaction['raw-request'] ? (
                <>
                  <Text variant="caption" tone="muted">
                    Callback request
                  </Text>
                  <Code value={v.interaction['raw-request']} />
                </>
              ) : null}
              {typeof v.interaction['raw-response'] === 'string' && v.interaction['raw-response'] ? (
                <>
                  <Text variant="caption" tone="muted">
                    Callback response
                  </Text>
                  <Code value={v.interaction['raw-response']} />
                </>
              ) : null}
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
          {tab === 'evidence' && !v.request && !v.response ? (
            <Text tone="muted">No request or response stored.</Text>
          ) : null}
          {tab === 'evidence' && v.corroborated_by?.length ? (
            <Card title="Corroborated by">
              {v.corroborated_by.map((row, index) => (
                <Text key={`${row.template_id ?? row.scanner ?? index}`}>
                  {[
                    row.scanner,
                    row.template_name ?? row.template_id,
                    row.basis === 'cve' ? 'Names the same CVE' : row.basis === 'cwe' ? 'Names the same weakness class' : row.basis,
                    row.shared?.length ? row.shared.join(', ') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ))}
            </Card>
          ) : null}
          {tab === 'evidence' && v.template_url && /^https?:\/\//i.test(v.template_url) ? (
            <Button
              title="View check"
              variant="outline"
              icon={<ExternalLink size={16} color={c.foreground} />}
              onPress={() => void openExternalUrl(v.template_url!)}
            />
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
          {v ? (
            <FocusedRescanSheet
              visible={rescanOpen}
              onClose={() => setRescanOpen(false)}
              projectId={project.id}
              body={{
                dimension: 'vulnerabilities',
                selection: pickSelection('vulnerabilities', [v as unknown as Record<string, unknown>], v.scan_id),
                template_ids: v.template_id ? [v.template_id] : [],
              }}
            />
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
