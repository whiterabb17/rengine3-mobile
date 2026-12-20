// Response and request shapes, ported from rengine3 frontend/src/lib/types and lib/api.
// Only the fields the app reads are listed; the server sends more.

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

export interface SearchPage<T> {
  items: T[];
  total: number;
  total_capped: boolean;
  error?: { message: string } | null;
}

// auth

export interface User {
  id: string;
  email: string;
  username: string;
  is_active: boolean;
  is_superuser: boolean;
  can_create_projects: boolean;
  project_ids: string[];
  features: string[];
  effective_features: string[];
  created_at: string;
}

export interface LoginResponse {
  mfa_required: boolean;
  mfa_token: string | null;
}

export interface About {
  version: string;
  release_url: string | null;
  mode: string;
  documentation_url: string;
  issue_url: string;
}

export type InstanceMode = 'bug_bounty' | 'corporate';

export interface InstanceSettings {
  instance_name: string;
  timezone: string;
  mode: string;
  onboarding_completed: boolean;
  capabilities: string[];
}

// projects

export interface Project {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  created_at: string;
}

// dashboard

export type DashboardWindow = '7d' | '14d' | '30d';

export interface SeverityCount {
  severity: string;
  count: number;
}

export interface DashboardSurfaceMetric {
  key: string;
  label: string;
  value: number;
}

export interface DashboardFinding {
  id: string;
  scan_id: string;
  target_id: string;
  target_value: string;
  template_id: string;
  name: string;
  severity: string;
  host: string | null;
  is_kev: boolean;
  is_new: boolean;
  cve_ids: string[];
  epss_score: number | null;
  cvss_score: number | null;
  discovered_at: string;
}

export interface DashboardRisk {
  total: number;
  actionable: number;
  kev: number;
  new_in_window: number;
  targets_affected: number;
  by_severity: SeverityCount[];
  queue: DashboardFinding[];
}

export interface DashboardOverview {
  generated_at: string;
  window: DashboardWindow;
  first_run: boolean;
  targets_total: number;
  targets_scanned: number;
  targets_never_scanned: number;
  targets_stale: number;
  targets_monitored: number;
  runs_total: number;
  runs_in_window: number;
  failed_in_window: number;
  surface: DashboardSurfaceMetric[];
  answering_hosts: number;
  risk: DashboardRisk;
}

export interface DashboardEvent {
  at: string;
  kind: string;
  label: string;
  title: string;
  detail: string | null;
  tone: string;
  scan_id: string | null;
}

export interface DashboardActivity {
  window: DashboardWindow;
  events: DashboardEvent[];
}

export interface DashboardReadiness {
  worker_online: boolean;
  worker_concurrency: number | null;
  checks_ready: boolean;
  checks_total: number;
}

// targets

export type TargetType = 'domain' | 'ip' | 'ip_range' | 'asn' | 'url';

export interface TagSummary {
  id: string;
  name: string;
  slug: string;
  color: string;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
}

export interface Organization extends OrganizationSummary {
  target_count?: number;
}

export interface Tag extends TagSummary {
  target_count?: number;
}

export interface Target {
  id: string;
  target_value: string;
  display_name?: string | null;
  target_type: TargetType;
  project_id: string;
  created_at: string;
  updated_at: string;
  organizations: OrganizationSummary[];
  tags: TagSummary[];
}

export interface TargetCreate {
  target_value: string;
  project_slug: string;
  display_name?: string | null;
  organization_names?: string[];
  tag_names?: string[];
}

export interface TargetValidation {
  valid: boolean;
  target_type: TargetType | null;
  error: string | null;
  target_value: string;
  target_id: string | null;
}

// scans

export const SCAN_STATUSES = ['pending', 'running', 'paused', 'completed', 'failed', 'cancelled'] as const;
export type ScanStatus = (typeof SCAN_STATUSES)[number];
export const LIVE_SCAN_STATUSES: readonly ScanStatus[] = ['pending', 'running', 'paused'];

export type ScanActivityStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'success'
  | 'partial'
  | 'failed'
  | 'skipped'
  | 'aborted';

export interface ScanFindings {
  critical: number;
  high: number;
  medium: number;
  covered: boolean;
}

export interface Scan {
  id: string;
  project_id: string;
  target_id: string;
  target_value?: string | null;
  engine_id: string | null;
  engine_name: string;
  context_name: string | null;
  scope: 'full' | 'focused';
  status: ScanStatus;
  subdomains_found: number;
  ips_found: number;
  open_ports_found: number;
  http_assets_found: number;
  vulnerabilities_found: number;
  endpoints_found: number;
  secrets_found: number;
  error: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
  new_subdomains: number | null;
  is_first_scan: boolean | null;
  findings?: ScanFindings | null;
  queue_position?: number | null;
  execution_config?: { target_value?: string; intensity?: string } | null;
}

export interface StageFigure {
  key: string;
  value: number;
  label: string;
}

export interface ScanActivity {
  id: string;
  scan_id: string;
  name: string;
  title: string;
  status: ScanActivityStatus;
  error: string | null;
  figures: StageFigure[];
  started_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
}

export interface ScanStats {
  total: number;
  by_status: Record<ScanStatus, number>;
}

export interface ScanBatchCreate {
  engine_id?: string | null;
  target_ids?: string[];
  intensity?: string | null;
}

export type Intensity = 'passive' | 'normal' | 'aggressive';

export interface ScanEngine {
  id: string;
  name: string;
  description: string | null;
  intensity: Intensity;
  builtin: boolean;
  last_used_at: string | null;
}

// surface

export interface SurfaceCoverage {
  dimension: string;
  label: string;
  noun: string;
  noun_plural: string;
  total: number;
  total_capped: boolean;
  targets_total: number;
  targets_covered: number;
}

export interface SurfaceOverview {
  project_id: string;
  targets_total: number;
  live_scans: number;
  exposures: number;
  cves: number;
  dimensions: SurfaceCoverage[];
}

export interface WebAsset {
  id: string;
  scan_id: string;
  target_id: string;
  target_value?: string | null;
  name: string;
  is_active: boolean;
  http_url: string | null;
  http_status: number | null;
  page_title: string | null;
  webserver: string | null;
  tech: string[];
  is_cdn: boolean;
  cdn_name: string | null;
  waf: string | null;
  resolved_ips: string[];
  vuln_count?: number;
  vuln_severity?: string | null;
  screenshot_path?: string | null;
  discovered_at: string;
}

// result explorer

export interface QueryFieldSpec {
  name: string;
  type: string;
  group: string;
  description: string;
  example: string;
  aliases: string[];
  values: string[];
  facet: string | null;
}

export interface QueryGroupSpec {
  key: string;
  label: string;
  description: string;
}

export interface QuerySchema {
  noun: string;
  noun_plural: string;
  group_dimensions: QueryGroupSpec[];
  fields: QueryFieldSpec[];
  flags: { value: string; description: string }[];
  examples: { query: string; description: string }[];
}

export interface QueryGroup {
  value: string;
  label: string;
  count: number;
  query: string;
}

export interface QueryGroups {
  dimension: string;
  groups: QueryGroup[];
  total_groups: number;
  truncated: boolean;
  rows: number;
  covered: number;
}

/** One facet value; the API names the value `value`, `name` or `key` depending on the dimension. */
export interface FacetEntry {
  value: string;
  label: string;
  count: number;
}

export interface Vulnerability {
  id: string;
  scan_id: string;
  target_id: string;
  target_value?: string | null;
  fingerprint: string;
  scanner: string;
  template_id: string;
  template_name: string;
  template_url: string | null;
  severity: string;
  protocol: string;
  description: string | null;
  impact: string | null;
  remediation: string | null;
  references: string[];
  tags: string[];
  cve_ids: string[];
  cwe_ids: string[];
  cvss_score: number | null;
  epss_score: number | null;
  is_kev: boolean;
  matched_at: string;
  host: string | null;
  ip: string | null;
  port: number | null;
  url: string | null;
  curl_command: string | null;
  request: string | null;
  response: string | null;
  extracted_results: string[];
  state: string;
  is_new: boolean;
  evidence: string;
  discovered_at: string;
}

export interface EndpointRow {
  id: string;
  scan_id: string;
  target_id: string;
  url: string;
  host: string;
  path: string;
  methods: string[];
  params: string[];
  status_code: number | null;
  content_type: string | null;
  title: string | null;
  primary_source: string;
  is_probed: boolean;
}

export interface EndpointPage extends SearchPage<EndpointRow> {
  page: number;
  size: number;
}

export interface Service {
  id: string;
  target_value?: string | null;
  ip: string;
  port: number;
  protocol: string;
  service_name: string | null;
  service_class: string;
  description: string;
  product: string | null;
  version: string | null;
  tls: boolean;
  is_http: boolean;
  host_count: number;
  hosts: string[];
  country: string | null;
  asn_org: string | null;
  is_sensitive: boolean;
  is_new: boolean;
  banner?: string | null;
  url?: string | null;
  title?: string | null;
  status_code?: number | null;
  screenshot_path?: string | null;
  web_count?: number;
}

export interface PortRead {
  id: string;
  ip: string;
  number: number;
  protocol: string;
  state: string;
  service_name: string | null;
  service_class: string;
  source: string;
  is_http: boolean;
  tls: boolean;
  product: string | null;
  version: string | null;
  banner: string | null;
  cpe: string[];
}

export interface SubdomainRelation {
  kind: string;
  reason: string;
  value: string;
  label: string;
  query: string;
  hosts: string[];
  total: number;
}

export interface SubdomainCorrelation {
  primary_asset: { id: string } | null;
  ports: PortRead[];
  related: SubdomainRelation[];
}

export interface HttpAssetDetail {
  id: string;
  tls_subject_dn?: string | null;
  tls_issuer_cn?: string | null;
  raw_request?: string | null;
  response_body?: string | null;
  response_headers: Record<string, unknown>;
  values_masked?: boolean;
}

export interface EndpointDetail extends EndpointRow {
  scheme: string;
  port: number;
  sources: string[];
  content_length: number | null;
  redirect_location: string | null;
  found_on: string | null;
  siblings: number;
  param_count: number;
  param_samples: unknown[];
  evidence: { source?: string; [key: string]: unknown }[];
}

export interface SecretSighting {
  id: string;
  host: string;
  url: string;
  source_label: string;
  context: string | null;
}

export interface SecretDetail extends Secret {
  context: string | null;
  values_masked: boolean;
  sightings_shown: SecretSighting[];
  sightings_truncated: boolean;
}

export interface IpGroup {
  ip: string;
  version: number;
  asn: number | null;
  asn_org: string | null;
  country: string | null;
  is_cdn: boolean;
  cdn_name: string | null;
  ptr_hostnames: string[];
  host_count: number;
  hosts: string[];
  port_count: number;
  has_sensitive: boolean;
  prefix?: string | null;
  is_alive?: boolean | null;
  asset_count?: number;
  ports?: PortRead[];
}

export interface SoftwareCve {
  id: string;
  target_value: string | null;
  cve: string;
  name: string;
  version: string;
  vendor: string;
  product: string;
  severity: string;
  cvss_score: number | null;
  epss_score: number | null;
  is_kev: boolean;
  confidence_label: string;
  fixed_in: string | null;
  description: string | null;
  host: string | null;
  url: string | null;
  is_new: boolean;
}

export interface Secret {
  id: string;
  target_value: string | null;
  kind_label: string;
  group_label: string;
  vendor: string;
  state: string;
  state_label: string;
  value: string;
  host: string;
  url: string;
  source_label: string;
  sightings: number;
  is_new: boolean;
  discovered_at: string;
}

// notifications

export interface AppNotification {
  id: string;
  project_id?: string | null;
  type: string;
  severity: string;
  title: string;
  message: string;
  notification_metadata: { url?: string; scan_id?: string; target_id?: string };
  is_read: boolean;
  created_at: string;
}

export interface NotificationStats {
  total: number;
  unread: number;
}

// what's new

export interface NewItem {
  id: string;
  kind: string;
  at: string;
  value: string;
  detail: string | null;
  tone: string;
  status: number | null;
  title: string | null;
  target_id: string | null;
  target_value: string | null;
  scan_id: string | null;
}

export interface NewSection {
  kind: string;
  total: number;
  items: NewItem[];
}

export interface NewGroup {
  id: string;
  subject: { kind: string; label: string; target_id: string | null; target_value: string | null };
  at: string;
  counts: Record<string, number>;
  sections: NewSection[];
  scan_id: string | null;
  scan_status: ScanStatus | null;
  severities: Record<string, number>;
  more: number;
}

export interface NewFeed {
  since: string;
  until: string | null;
  basis: string;
  marked_at: string | null;
  window: string | null;
  counts: Record<string, number>;
  groups: NewGroup[];
  events: number;
  truncated: boolean;
}

export interface NewUnseen {
  count: number;
  since: string | null;
}

// live events

export interface SSEMessage {
  channel: string;
  type: 'notification' | 'activity' | 'scan' | string;
  data: Record<string, unknown>;
  ts: string;
}

export interface ScanEvent {
  kind: string;
  scan_id: string;
  activity_id?: string | null;
  stage?: string;
  status?: string;
  title?: string;
  message?: string;
  counts?: Record<string, number>;
  error?: string | null;
}

// vulnerability depth

export interface BulkTriageBody {
  fingerprints?: string[];
  template_ids?: string[];
  state: string;
  reason?: string | null;
}

export interface BulkTriageResult {
  state: string;
  fingerprints: number;
  updated: number;
  reasons: number;
}

export interface IssueRead {
  template_id: string;
  template_name: string;
  severity: string;
  scanner: string;
  protocol: string;
  findings: number;
  hosts: number;
  addresses: number;
  locations: number;
  sample_hosts: string[];
  corroborated: number;
  proven: number;
  new_count: number;
  states: Record<string, number>;
  first_seen: string;
  last_seen: string;
}

export interface IssuePage {
  items: IssueRead[];
  total: number;
  total_capped: boolean;
  error?: { message: string } | null;
}

export interface IntelSignal {
  kind: string;
  label: string;
  help: string;
  tone: string;
  weight: number;
  reason: string;
}

export interface CveIntel {
  cve: string;
  epss_score: number | null;
  epss_percentile: number | null;
  band_label: string | null;
  is_kev: boolean;
  kev?: {
    required_action?: string | null;
    date_added?: string | null;
    due_date?: string | null;
    known_ransomware?: boolean | null;
  } | null;
  description: string | null;
  pocs: { url: string; source?: string | null }[];
  poc_count: number;
  patch_available: boolean | null;
  published_at: string | null;
}

export interface FindingIntel {
  exploit_score: number;
  signals: IntelSignal[];
  cves: CveIntel[];
  stale: boolean;
}

export interface ScanCommand {
  id: string;
  scan_id: string;
  activity_id: string | null;
  tool: string;
  command: string;
  status: string;
  return_code: number | null;
  error: string | null;
  duration_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface ScanCommandDetail extends ScanCommand {
  output: string | null;
}

// scan comparison

export interface CompareRunSide {
  scan_id: string;
  engine_name: string;
  context_name?: string | null;
  intensity: string;
  scope: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
  stages_ran: number;
  stages_planned: number;
  counts: Record<string, number>;
}

export interface DimensionVerdict {
  dimension: string;
  comparability: string;
  covered_baseline: boolean;
  covered_current: boolean;
  compared: boolean;
  confirmed: boolean;
  note: string;
}

export interface DimensionDelta {
  dimension: string;
  label: string;
  noun: string;
  noun_plural: string;
  verdict: DimensionVerdict;
  total_baseline: number;
  total_current: number;
  appeared: number;
  changed: number;
  disappeared: number;
  unconfirmed: number;
  unchanged: number;
  intel_moved: number;
}

export interface ComparableRun {
  scan_id: string;
  engine_name: string;
  status: string;
  scope: string;
  started_at: string | null;
  duration_seconds: number | null;
  counts: Record<string, number>;
  dimensions: string[];
  comparable: boolean;
  reason: string;
}

export interface RunDifference {
  key: string;
  label: string;
  baseline: string | null;
  current: string | null;
  material: boolean;
}

export interface ScanComparison {
  target_id: string;
  target_value: string;
  target_type: string;
  baseline: CompareRunSide;
  current: CompareRunSide;
  dimensions: DimensionDelta[];
  run_diff: RunDifference[];
  runs_between: number;
  comparability: string;
  headline: string;
  summary: string;
  changes_total: number;
  live: boolean;
  suggestion: ComparableRun | null;
}

export interface ChangeField {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
  tone: 'up' | 'down' | 'neutral' | string;
}

export interface ChangeRow {
  key: string;
  dimension: string;
  verb: string;
  signal: string;
  title: string;
  subtitle: string;
  scan_id: string;
  fields: ChangeField[];
  severity: string | null;
  status: number | null;
  port: number | null;
  is_kev: boolean;
  sensitive: boolean;
}

export interface ChangeRows {
  dimension: string;
  items: ChangeRow[];
  total: number;
  page: number;
  size: number;
}
