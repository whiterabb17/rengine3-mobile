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
  error?: { message: string; hint?: string | null } | null;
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

export interface ScanTagSummary {
  id: string;
  name: string;
}

export interface SourceIpCheck {
  phase: 'start' | 'end' | string;
  checked_at: string;
  proxied: boolean;
  ipv4: string | null;
  ipv6: string | null;
  failure: string | null;
}

export interface SourceIpRecord {
  state: 'off' | 'measured' | string;
  checks: SourceIpCheck[];
}

export interface Scan {
  id: string;
  project_id: string;
  target_id: string;
  target_value?: string | null;
  engine_id: string | null;
  engine_name: string;
  context_id?: string | null;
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
  paused_seconds?: number | null;
  new_subdomains: number | null;
  is_first_scan: boolean | null;
  staged?: boolean | null;
  findings?: ScanFindings | null;
  queue_position?: number | null;
  execution_config?: {
    target_value?: string;
    target_type?: string;
    intensity?: string;
    http_protocol?: string;
    excluded_subdomains?: string[];
    excluded_paths?: string[];
    excluded_ips?: string[];
    global_rate_limit_ceiling?: number | null;
    stages?: Record<string, { enabled?: boolean }>;
  } | null;
  tags?: ScanTagSummary[];
  target_runs?: number | null;
  source_ip?: SourceIpRecord | null;
  seed_count?: number;
  auth_summary?: string | null;
  schedule_type?: string | null;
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
  result?: Record<string, unknown>;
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
  context_id?: string | null;
  target_ids?: string[];
  intensity?: string | null;
  tags?: string[];
}

export interface ScanCreate {
  engine_id?: string | null;
  context_id?: string | null;
  target_id?: string | null;
  target_value?: string | null;
  intensity?: string | null;
  tags?: string[];
}

export interface ScanCancelAll {
  cancelled: number;
}

export interface ScanDay {
  day: string;
  runs: number;
  failed: number;
  critical: number;
  high: number;
  medium: number;
}

export interface ScanDaily {
  since: string;
  days: ScanDay[];
  window: ScanDay;
}

export interface ScanTrendPoint {
  scan_id: string;
  started_at: string;
  critical: number;
  high: number;
  medium: number;
}

export interface ScanTargetTrend {
  target_id: string;
  points: ScanTrendPoint[];
}

export interface PreviewPhase {
  phase: string;
  label: string;
  tools: { capability: string; label: string; status: string; reason?: string | null }[];
}

export interface ScanPreview {
  target_id: string;
  target_value: string;
  target_type: string;
  engine_id: string;
  engine_name: string;
  context_id: string | null;
  context_name: string | null;
  phases: PreviewPhase[];
  summary: {
    auth_summary?: string | null;
    proxy_name?: string | null;
    estimated_duration_human?: string | null;
    estimated_duration_seconds?: number;
    seed_count?: number;
    rate_summary?: string;
    http_protocol?: string;
    follow_redirects?: boolean | null;
    custom_header_names?: string[];
    excluded_subdomains_count?: number;
    excluded_paths_count?: number;
    excluded_ips_count?: number;
    excluded_subdomains?: string[];
    excluded_paths?: string[];
    excluded_ips?: string[];
    included_subdomains?: string[];
    thread_multiplier?: number;
    timeout_multiplier?: number;
  };
  warnings: string[];
}

export interface RescanSchema {
  dimensions: {
    dimension: string;
    label: string;
    noun: string;
    noun_plural: string;
    seed_kind: string;
    default_stages: string[];
  }[];
  rescannable_stages: string[];
  max_assets: number;
  max_scans: number;
}

export interface RescanCreate {
  parent_scan_id?: string | null;
  dimension?: string | null;
  assets?: string[] | null;
  selection?: {
    dimension: string;
    picks?: { value: string; scan_id?: string | null }[];
    query?: { filter: Record<string, unknown>; scan_ids: string[] } | null;
    exclude?: string[];
  } | null;
  stages?: string[] | null;
  context_id?: string | null;
  intensity?: string | null;
  template_ids?: string[] | null;
}

export interface RunPreview {
  dimension: string;
  seed_kind: string;
  noun: string;
  noun_plural: string;
  asset_count: number;
  matched: number;
  target_count: number;
  capped: boolean;
  targets: { target_id: string; target_value: string; scan_id: string; count: number }[];
  stage_titles: string[];
}

export interface FocusedRun {
  run_group_id: string;
  scans: Scan[];
  noun: string;
  noun_plural: string;
  asset_count: number;
  matched: number;
  target_count: number;
  capped: boolean;
  stage_titles: string[];
}

export interface ScanTagRead {
  id: string;
  name: string;
  scan_count: number;
}

export interface ScanContext {
  id: string;
  project_id: string;
  created_by: string;
  name: string;
  description: string | null;
  auth_type: string;
  auth_summary: string;
  proxy_id: string | null;
  last_used_at: string | null;
  carries_credentials: boolean;
}

export type Intensity = 'passive' | 'normal' | 'aggressive';

export interface ScanEngine {
  id: string;
  created_by: string;
  name: string;
  description: string | null;
  intensity: Intensity;
  builtin: boolean;
  last_used_at: string | null;
  carries_credentials: boolean;
}

// surface

export interface SurfaceTargetRead {
  target_id: string;
  target_value: string;
  target_type: string;
  scan_id: string | null;
  scan_status: ScanStatus | null;
  observed_at: string | null;
  stale: boolean;
}

export interface SurfaceCoverage {
  dimension: string;
  label: string;
  noun: string;
  noun_plural: string;
  total: number;
  total_capped: boolean;
  targets_total: number;
  targets_covered: number;
  observed_from: string | null;
  observed_to: string | null;
  covered: SurfaceTargetRead[];
  uncovered: SurfaceTargetRead[];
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
  sources?: string[];
  cname?: string | null;
  is_wildcard?: boolean;
  is_important?: boolean;
  tls_expired?: boolean | null;
  tls_self_signed?: boolean | null;
  tls_not_after?: string | null;
  hygiene_issues?: string[];
  posture_issues?: string[];
  vuln_count?: number;
  vuln_severity?: string | null;
  screenshot_path?: string | null;
  render_hash?: string | null;
  render_count?: number | null;
  render_targets?: number | null;
  title_count?: number | null;
  title_targets?: number | null;
  favicon_hash?: string | null;
  favicon_count?: number | null;
  favicon_targets?: number | null;
  ports?: number[];
  endpoint_count?: number | null;
  matched_in?: { field: string; label: string; term: string; snippet: string | null }[];
  cross_links?: {
    kind: string;
    label: string;
    value: string;
    query: string;
    peers: { host: string; target_id: string | null; target_value: string }[];
    targets: string[];
    hosts: number;
  }[];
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
  future?: boolean;
}

export interface QueryGroupSpec {
  key: string;
  label: string;
  description: string;
}

export interface QueryLead {
  query: string;
  description: string;
  count?: number;
  capped?: boolean;
}

export interface QueryLeads {
  leads: QueryLead[];
  total: number;
  total_capped?: boolean;
  filtered?: boolean;
  computed?: boolean;
}

export interface QuerySchema {
  noun: string;
  noun_plural: string;
  group_dimensions: QueryGroupSpec[];
  fields: QueryFieldSpec[];
  flags: { value: string; description: string }[];
  examples: { query: string; description: string }[];
  operators?: { symbol: string; description: string }[];
  connectors?: { symbol: string; description: string }[];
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
  cvss_metrics?: string | null;
  epss_score: number | null;
  epss_percentile?: number | null;
  is_kev: boolean;
  kev_ransomware?: boolean;
  kev_due_date?: string | null;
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
  reason?: string | null;
  is_new: boolean;
  evidence: string;
  discovered_at: string;
  values_masked?: boolean;
  interaction?: Record<string, unknown>;
  matcher_name?: string | null;
  extractor_name?: string | null;
  authors?: string[];
  poc_count?: number | null;
  exploit_score?: number;
  hackerone_reports?: number | null;
  host_count?: number;
  replays?: number;
  colocated?: number;
  observed_at?: string | null;
  path?: string | null;
  scheme?: string | null;
  cpe?: string | null;
  host_findings?: Record<string, number>;
  asset?: {
    host?: string | null;
    url?: string | null;
    status_code?: number | null;
    title?: string | null;
    webserver?: string | null;
    tech?: string[];
    screenshot_path?: string | null;
    ip?: string | null;
    asn?: number | null;
    asn_org?: string | null;
    country?: string | null;
    is_cdn?: boolean;
    cdn_name?: string | null;
    waf?: string | null;
    open_ports?: number;
    service_name?: string | null;
    names_on_ip?: number;
    endpoints?: number;
    software_cves?: number;
  } | null;
  corroborated_by?: {
    scanner?: string;
    template_id?: string;
    template_name?: string;
    severity?: string;
    basis?: string;
    shared?: string[];
  }[];
}

export interface EndpointRow {
  id: string;
  scan_id: string;
  target_id: string;
  url: string;
  host: string;
  path: string;
  dir_path?: string;
  methods: string[];
  params: string[];
  status_code: number | null;
  content_type: string | null;
  title: string | null;
  primary_source: string;
  is_probed: boolean;
  interest?: string[];
  sources?: string[];
  endpoint_class?: string;
  is_new?: boolean;
  tech?: string[];
  depth?: number;
  found_on?: string | null;
  signature?: string;
}

export interface EndpointPage extends SearchPage<EndpointRow> {
  page: number;
  size: number;
}

export interface Service {
  id: string;
  scan_id?: string | null;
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
  source?: string;
  registered?: boolean;
  is_cdn?: boolean;
  cdn_name?: string | null;
  prefix?: string | null;
  asn?: number | null;
  scan_policy?: string | null;
  ai_services?: string[];
  ai_models?: string[];
  state?: string;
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
  url?: string;
  final_url?: string | null;
  host?: string;
  port?: number;
  scheme?: string;
  method?: string | null;
  path?: string | null;
  status_code?: number | null;
  chain_status_codes?: number[];
  title?: string | null;
  webserver?: string | null;
  content_type?: string | null;
  content_length?: number | null;
  location?: string | null;
  response_time?: number | null;
  words?: number | null;
  lines?: number | null;
  tech?: string[];
  favicon_hash?: string | null;
  content_hash?: string | null;
  header_hash?: string | null;
  jarm?: string | null;
  ip?: string | null;
  a_records?: string[];
  aaaa_records?: string[];
  cname?: string | null;
  asn?: number | null;
  asn_org?: string | null;
  is_cdn?: boolean;
  cdn_name?: string | null;
  waf?: string | null;
  tls_version?: string | null;
  tls_cipher?: string | null;
  tls_subject_cn?: string | null;
  tls_subject_dn?: string | null;
  tls_sans?: string[];
  tls_issuer?: string | null;
  tls_issuer_cn?: string | null;
  tls_issuer_org?: string | null;
  tls_serial?: string | null;
  tls_fingerprint?: string | null;
  tls_not_before?: string | null;
  tls_not_after?: string | null;
  tls_expired?: boolean | null;
  tls_self_signed?: boolean | null;
  screenshot_path?: string | null;
  hygiene_issues?: string[];
  hygiene_checked?: string[];
  ai_service?: string | null;
  ai_category?: string | null;
  ai_endpoint?: string | null;
  ai_models?: string[];
  raw_request?: string | null;
  response_body?: string | null;
  response_headers: Record<string, unknown>;
  values_masked?: boolean;
  hygiene?: { key: string; failed: boolean; evidence?: string | null }[];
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
  param_samples: Record<string, unknown>[];
  variants?: number;
  more_variants?: boolean;
  words?: number | null;
  lines?: number | null;
  response_time?: number | null;
  tech?: string[];
  depth?: number;
  evidence: {
    source?: string;
    label?: string;
    kind?: string;
    detail?: string | null;
    found_on?: string | null;
    observed_at?: string | null;
  }[];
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
  targets?: string[];
}

export interface SoftwareCve {
  id: string;
  scan_id?: string;
  target_value: string | null;
  cve: string;
  name: string;
  version: string;
  vendor: string;
  product: string;
  version_check?: string | null;
  range_source?: string | null;
  range_source_label?: string | null;
  severity: string;
  cvss_score: number | null;
  epss_score: number | null;
  is_kev: boolean;
  confidence_label: string;
  fixed_in: string | null;
  description: string | null;
  host: string | null;
  ip?: string | null;
  url: string | null;
  cpe?: string | null;
  evidence?: string | null;
  evidence_label?: string | null;
  version_source?: string | null;
  version_source_label?: string | null;
  is_new: boolean;
  kev_ransomware?: boolean;
  kev_due_date?: string | null;
  epss_percentile?: number | null;
  confidence?: string;
  caveats?: { kind: string; label: string }[];
  fixed_in_assets?: number | null;
  exploit_score?: number | null;
  port?: number | null;
  discovered_at?: string | null;
}

export interface Secret {
  id: string;
  scan_id?: string;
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
  hosts?: number;
  subject?: string | null;
  meta?: Record<string, unknown>;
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
  dimension?: string | null;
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
  coverage?: { label: string; baseline: string | null; current: string | null }[];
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
  mobile_apps?: { added: number; removed: number } | null;
  setting_diff?: { stage: string; title: string; field: string; label: string; before: string | null; after: string | null }[];
  settings_identical?: number;
  generated_at?: string;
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
  rank?: number;
  title: string;
  subtitle: string;
  scan_id: string;
  fields: ChangeField[];
  severity: string | null;
  status: number | null;
  port: number | null;
  is_kev: boolean;
  sensitive: boolean;
  screenshots?: { baseline: string | null; current: string | null } | null;
}

export interface ChangeRows {
  dimension: string;
  items: ChangeRow[];
  total: number;
  page: number;
  size: number;
}

// phase 1 extras

export interface ActivityLog {
  id: string;
  timestamp: string;
  level: string;
  event_type: string;
  title: string;
  description: string | null;
  project_id: string | null;
  target_id: string | null;
  scan_id: string | null;
  target_value: string | null;
}

export interface Updates {
  status: string;
  enabled: boolean;
  installed: string;
  latest: string | null;
  behind: boolean;
  security: boolean;
  releases: { version: string; tag: string; published_at: string; url: string; notes: string; security: boolean }[];
  checked_at: string | null;
  error: string | null;
  command: string[];
  command_note: string | null;
  guide_url: string | null;
  releases_url: string | null;
}

export interface SurfaceDeleteResult {
  dimension: string;
  deleted: number;
  related: Record<string, number>;
}

export interface QueryCounts {
  counts: Record<string, number>;
  capped: Record<string, boolean>;
  computed: boolean;
}

export interface CoverageRow {
  id: string;
  scanner?: string;
  source?: string;
  label?: string;
  group?: string;
  status: string;
  hosts_covered?: number;
  hosts_total?: number;
  hosts_scanned?: number;
  hosts_dropped_count?: number;
  matched?: number;
  urls_found?: number;
  urls_stored?: number;
  templates_selected?: number | null;
  templates_loaded?: number | null;
  requests_sent?: number | null;
  echo_filtered?: number | null;
  errors?: number | null;
  capped?: boolean;
  cap_reason?: string | null;
  error?: string | null;
}

export interface SecretCoverage {
  ran: boolean;
  partial: boolean;
  scans: number;
  documents_total: number;
  documents_read: number;
  truncated?: number;
  detectors?: number;
  secrets: number;
  exposed: number;
  rows: { source: string; source_label: string; status: string; secrets: number; error: string | null }[];
}

export interface RenderGroups {
  groups: { hash: string; label: string; count: number; hosts: string[]; screenshot_path: string | null; query: string }[];
  total_groups: number;
  grouped: number;
  ungrouped: number;
  blank: number;
  unrendered: number;
  error?: { message: string } | null;
}

export interface TimelineResult {
  scans: { id: string; started_at: string | null; status: string }[];
  runs: number;
  items: {
    host: WebAsset;
    state: string;
    flags: string[];
    transitions: number;
  }[];
  total: number;
  counts: Record<string, number>;
  error?: { message: string } | null;
}

export interface EndpointTreeNode {
  key: string;
  name: string;
  path: string;
  host: string | null;
  kind: string;
  depth: number;
  query: string | null;
  direct_count?: number;
  subtree_count?: number;
  unprobed?: number;
  new_count?: number;
  identity?: { status_code: number | null; title: string | null; tech?: string[] } | null;
  children?: EndpointTreeNode[];
  leaf?: EndpointRow | null;
}

export interface EndpointTree {
  mode: string;
  nodes: EndpointTreeNode[];
  total_endpoints: number;
  total_nodes: number;
  truncated: boolean;
  error?: { message: string } | null;
}

export interface EndpointHostPage {
  items: EndpointTreeNode[];
  total: number;
  total_endpoints: number;
  root_only: number;
  page: number;
  size: number;
}

export interface MergedLeaf {
  key: string;
  path: string;
  name: string;
  params: string[];
  param_count: number;
  endpoint_class: string;
  hosts: number;
  endpoints: number;
  status_mix: Record<string, number>;
  unprobed: number;
  interest: string[];
  sources: string[];
  host_names: string[];
  new_count: number;
  sample_id: string;
  sample_url: string;
  sample_status: number | null;
  query: string;
}

export interface MergedLeafPage {
  items: MergedLeaf[];
  total: number;
  truncated: boolean;
  error?: { message: string } | null;
}

export interface RecheckChange {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
  tone: string;
  untested?: boolean;
}

export interface Recheck {
  id: string;
  scan_id: string;
  parent_scan_id: string;
  dimension: string;
  asset_kind: string;
  asset_key: string;
  changed: boolean;
  changes: RecheckChange[];
  created_at: string;
  status: string;
  stage_titles: string[];
  duration_seconds: number | null;
}

export interface GonePage extends EndpointPage {
  previous_scan_id: string | null;
  previous_scan_at: string | null;
}

export interface CloudBucket {
  id: string;
  name: string;
  provider: string;
  url: string | null;
  access: string;
  region: string | null;
  object_count: number | null;
  size?: number | null;
  source?: string;
  first_seen?: string;
  discovered_at?: string;
  state: string;
}

export interface CloudBucketSummary {
  covered: boolean;
  scan_id: string;
  target_id: string;
  candidates: number;
  rows: CloudBucket[];
  open_count: number;
  total: number;
  access_counts?: Record<string, number>;
  provider_counts?: Record<string, number>;
  observed_at?: string | null;
}

export interface CorrelationGraph {
  hosts: { id: string; name: string; live: boolean; status: number | null; title: string | null; target: string | null }[];
  hubs: {
    id: string;
    kind: string;
    value: string;
    label: string;
    count: number;
    targets?: number;
    common?: boolean;
    platform?: boolean;
    platform_label?: string;
    query: string | null;
    members: number[];
  }[];
  kinds: { key: string; label: string; help: string; hosts: number; default?: boolean }[];
  total_hosts: number;
  estate_hosts?: number;
  shared_hosts: number;
  targets_total?: number;
  truncated: boolean;
}

export interface InterestSignal {
  source: string;
  kind: string;
  kind_label: string;
  label: string;
  reason: string;
  evidence: string | null;
  weight: number;
  rule_id: string | null;
  model: string | null;
  judgement: boolean;
}

export interface InterestRow {
  subdomain_id: string;
  target_id: string;
  target_value?: string | null;
  host: string;
  score: number;
  band: string;
  kinds: string[];
  signals?: InterestSignal[];
  sources?: string[];
  http_status: number | null;
  page_title: string | null;
  tech?: string[];
  webserver?: string | null;
  resolved_ips?: string[];
  asn?: number | null;
  asn_org?: string | null;
  is_cdn?: boolean;
  screenshot_path?: string | null;
  is_new: boolean;
  dismissed: boolean;
}

export interface TargetEstate {
  target_id: string;
  scan_id: string | null;
  root: string;
  counts: { untracked: number };
  domains: {
    domain: string;
    target_id: string | null;
    strength: number;
    state: string;
    dossier?: {
      resolves: boolean | null;
      ports: number[];
      registered_at: string | null;
      registrar: string | null;
      takeover_provider: string | null;
    } | null;
    signals: { kind: string; label: string; strength: string; detail: string; count: number }[];
  }[];
  providers: { name: string; kind: string; count: number; detail: string; query: string | null }[];
  neighbours: { host: string; subject: string; names: number; provider: string | null }[];
}

export interface LookalikeSummary {
  covered: boolean;
  scan_id: string | null;
  target_id: string | null;
  observed_at: string | null;
  apex: string | null;
  permutations: number | null;
  fetched: boolean;
  rows: {
    id: string;
    domain: string;
    display: string;
    technique: string;
    verdict: string;
    link_reason: string | null;
    parked: boolean;
    http_status: number | null;
    final_url: string | null;
    title: string | null;
    similarity: number | null;
    registrar: string | null;
    state: string;
  }[];
  verdicts: Record<string, number>;
  registered: number;
}

export interface InterestCatalog {
  kinds: { key: string; label: string; help: string }[];
  sources: { key: string; label: string; help: string }[];
  bands: { key: string; label: string; tone?: string; floor?: number }[];
}

export interface EngineCatalog {
  stages: { name: string; title: string; applies_to: string[]; produces?: string[] }[];
}

export interface SoftwareCoverage {
  components: number;
  mapped: number;
  unmapped: number;
  matched: number;
  findings: number;
  capped_at: number | null;
  feed_ready: boolean;
  feed_age_hours: number | null;
  stale: boolean;
}

export interface InterestPage {
  rows: InterestRow[];
  total: number;
  summary: {
    total: number;
    bands?: Record<string, number>;
    sources?: Record<string, number>;
    kinds?: Record<string, number>;
    dismissed: number;
    judged_hosts: number;
    judged_at?: string | null;
    model?: string | null;
    ai_available?: boolean;
    ai_enabled?: boolean;
    stale?: boolean;
  };
}

export interface ScanVulnerabilitiesOverview {
  ran?: boolean;
  coverage?: CoverageRow[];
  total?: number;
  issues?: number;
  actionable?: number;
  new_count?: number;
  kev_count?: number;
  proven_count?: number;
  suppressed?: number;
  headline?: string;
  headline_detail?: string;
  headline_query?: string;
  affected_hosts?: number;
  scanned_hosts?: number;
  by_severity?: Record<string, number> | { severity: string; count: number; label?: string }[];
  top_findings?: { id: string; template_id: string; name: string; severity: string; host: string | null; host_count: number; is_kev: boolean }[];
  top_hosts?: { host: string; total: number; worst: string; query: string }[];
}

export interface InsightStat {
  key: string;
  label: string;
  value: number;
  filter?: string | null;
}

export interface SubdomainInsights {
  surface?: InsightStat[];
  attention?: { key: string; label: string; count: number; filter: string; tone: string }[];
  sources?: { name: string; count: number }[];
  single_source?: number;
  resolution?: { key: string; label: string; count: number }[];
  status_reframe?: { key: string; label: string; count: number }[];
  cert_buckets?: { key: string; label: string; count: number }[];
  top_tech?: { name: string; count: number }[];
  tech_total?: number;
  geography?: { name: string; count: number }[];
  geo_total?: number;
  clusters?: { kind: string; reason: string; value: string; count: number }[];
}

export interface HostingComposition {
  hosts: number;
  resolving: number;
  attributed: number;
  networks: number;
  fronting: { kind: string; label: string; count: number; query: string | null }[];
  by_network: {
    id: string;
    label: string;
    detail: string | null;
    count: number;
    query: string | null;
    fronting?: { kind: string; label: string; count: number; query: string | null }[];
  }[];
}

export interface HygieneSummary {
  hosts: number;
  evaluated: number;
  pending: number;
  clean: number;
  warning: number;
  info: number;
  checks: { key: string; failing: number; applicable: number; query: string }[];
}

export interface DomainPostureSummary {
  covered: boolean;
  evaluated: number;
  zone_count: number;
  clean: number;
  warning: number;
  spoofable: number;
  hosts: number;
  checks: { key: string; failing: number; applicable: number; query: string }[];
}

export interface OriginSample {
  host: string;
  url: string;
  ip: string | null;
  port: number;
  status_code: number | null;
  title: string | null;
  webserver: string | null;
  cdn_name: string | null;
}

export interface OriginFinding {
  kind: string;
  confidence: string;
  exposed: OriginSample;
  fronted: OriginSample[];
  fronted_total: number;
  evidence: { kind: string; label: string; value: string }[];
  open_ports: number[];
  sensitive_ports: number[];
  query: string;
}

export interface OriginExposure {
  findings: OriginFinding[];
}

export interface ScanStructure {
  endpoints: number;
  hosts: number;
  probed: number;
  directories?: number;
  max_depth?: number;
  with_params?: number;
  headline?: string | null;
  findings?: { kind: string; label: string; detail: string; count: number; query: string; samples: string[] }[];
  shared_paths?: { path: string; hosts: number; endpoints: number; query: string }[];
  interest?: { key: string; label: string; detail: string | null; count: number; hosts: number; query: string }[];
  by_class?: { key: string; label: string; detail: string | null; count: number; hosts: number; query: string }[];
  by_source?: { key: string; label: string; detail: string | null; count: number; hosts: number; query: string }[];
}

export interface ScanExposure {
  services: number;
  addresses: number;
  web_services?: number;
  non_web_services?: number;
  answering_http?: number;
  sensitive: number;
  named?: number;
  passive_only?: number;
  nonstandard_web?: number;
  scanned?: number;
  bands?: { key: string; label: string; count: number; addresses: number; query: string }[];
  top_services?: { key: string; label: string; detail: string | null; count: number; query: string }[];
  coverage?: { key: string; label: string; detail: string | null; count: number; query: string }[];
}

export interface FindingLifespanRow {
  finding: Vulnerability;
  group: string;
  state: string;
  first_seen_at: string | null;
  open_since: string | null;
  open_days: number | null;
  regressions: number;
  is_new: boolean;
  triage_state: string;
}

export interface CheckTimelineRow {
  template_id: string;
  template_name: string;
  severity: string;
  is_kev: boolean;
  flags: string[];
  hosts_now: number | null;
  peak: number;
}

export interface FindingTimelineResult {
  scans: { id: string; started_at: string | null; status: string }[];
  runs: number;
  mode: string;
  stats?: {
    open_now: number | null;
    open_delta: number | null;
    untested: number;
    regressed: number;
    fixed: number;
    oldest_open_days: number | null;
    oldest_open_name: string | null;
  } | null;
  check_stats?: {
    checks: number;
    tested_checks: number | null;
    spread: number;
    shrank: number;
    cleared: number;
    library_new: number;
  } | null;
  items: FindingLifespanRow[];
  checks: CheckTimelineRow[];
  total: number;
  counts: Record<string, number>;
  error?: { message: string } | null;
}

export interface ServiceTimelineResult {
  scans: { id: string; started_at: string | null; status: string }[];
  runs: number;
  mode: string;
  addresses: {
    ip: string;
    hosts: string[];
    host_count: number;
    asn_org: string | null;
    flags: string[];
    open_now: number;
    changes: number;
  }[];
  ports: {
    port: number;
    protocol: string;
    service_name: string | null;
    product: string | null;
    flags: string[];
    now: number;
    peak: number;
  }[];
  total: number;
  counts: Record<string, number>;
  error?: { message: string } | null;
}

export interface HostBrief {
  host: string;
  total: number;
  probed: number;
  live: number;
  with_params: number;
  api: number;
  walled: number;
  interesting: number;
  new: number;
  gone: number;
  findings: number;
  previous_scan_at: string | null;
  params: { name: string; count: number; interest: string | null }[];
  params_total: number;
  by_class: Record<string, number>;
  static_total: number;
}
