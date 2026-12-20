# reNgine 3 Mobile — Web UI Full Parity Roadmap (`TODO.md`)

This document tracks every feature, screen, sheet, filter, bulk action, and `/api/v1` integration required to bring `rengine3-mobile` to **full functional parity** with the `rengine3` web UI (`frontend/`).

Items marked `[x]` are already shipped in the `v0.1.0` mobile baseline. Items marked `[ ]` are remaining work for 1:1 parity.

> **Explicit Scope Exclusion:** **MCP Agents (`/agents`, `/api/v1/mcp/*`)** are intentionally excluded from the mobile app by product decision.

---

## 0. Cross-Cutting Platform Foundations

### 0.1 Access Control, Modes & Capabilities
- [x] Per-user feature check helper (`hasFeature` / `useFeature`) reading `user.is_superuser` and `user.effective_features`
- [x] Basic feature hiding on `scans`, `targets`, `triage`, `secrets`
- [x] **Full feature-gate coverage** across all 15 platform features:
  - `scans`, `scan_setup`, `tripwires`, `targets`, `triage`, `delete`, `secrets`, `reporting`, `issues`, `burp`, `ai`, `toolbox`, `bounty_hub`, `remote_control`, `api_access`
- [x] **`GrantedControl` mobile pattern**: optionally render disabled controls with an explanation sheet/toast when a feature is not granted, matching web UX
- [x] **Feature-refused reconciliation**: on `403` feature-refusal responses, refresh `/auth/me` so revoked/granted features update live without re-login
- [x] **Project-lost reconciliation**: when an API call indicates the active project was deleted or access was revoked, re-fetch `/projects` and fall back cleanly
- [ ] **Instance mode & capability store** (`GET /instance-settings` / `GET /about`): _Shipped: the store (mode, capabilities, instance name). Remaining: mode-specific surfaces, which arrive with their screens._
  - Track `mode` (`bug_bounty` vs `corporate`), `capabilities` (e.g. `bounty_programs`), and custom `instance_name`
  - Show/hide mode-specific surfaces (Bounty Hub, Watches, Bounty Dashboard widgets in `bug_bounty` mode; Ownership, Domain Posture, Certs, Hygiene corporate widgets in `corporate` mode)

### 0.2 Shared Scope, Media, Search & Real-Time Chrome
- [x] Server switcher + per-server `SecureStore` session tokens + single-flight/cross-isolate refresh lock
- [x] Project switcher (`GET /projects`) + per-server persisted active project
- [x] Foreground SSE stream (`GET /events/stream?channels=broadcast,project:<id>`) + background notification polling
- [x] **Reusable Scope Bar component** (`targetIds[]`, `organizationId`, `tagId`) shared by Dashboard, Exposures, Ask, and Surface views
- [x] **Authenticated media loader & image viewer**:
  - Load protected scan screenshots and report previews (`/api/v1/media/...`, `/reports/{id}/preview`) with `Authorization: Bearer <access>` headers
  - Pinch-to-zoom full-screen image modal + share/save sheet
- [ ] **Authenticated file download & share helper** (`expo-file-system` + `expo-sharing`) for CSV/JSON/TXT/PDF/YAML exports and uploads (`expo-document-picker`) _Shipped: authenticated download and share. Remaining: uploads with `expo-document-picker`._
- [ ] **Global Command & Search Sheet** (mobile equivalent of `Ctrl/⌘+K`):
  - Recent scans/targets visited and recent queries
  - Live target search (`GET /targets/search?target_value`) & target validation (`POST /targets/validate`)
  - Quick jump to CVE (`GET /cves/{cve}`), hash/asset lookup, or scoped dimension search
  - Natural-language question detection -> jump straight into Ask (`GET /ask/estate/status`)
  - Command mode (`>`): Start scan, Pause/Resume/Cancel live scans, Cancel all unfinished scans (`POST /scans/cancel-all`), Add target, New engine, New context, Switch project, Switch theme, Navigate to any section
- [ ] **Quick-Create Action Sheet** (`+` menu): Add target, Discover org domains (Toolbox), New engine, New context
- [ ] **Global Live Activity Sheet / Drawer** (`GET /activity?page&size&project_id` + SSE `activity` events):
  - Live running scan cards with stage progress, elapsed vs previous duration, Cancel scan, and Rescan
  - Infinite-scrolling day-grouped activity log
- [ ] **Instance Update Banner & Dialog** (`GET /updates`, `POST /updates/check`) for superusers

---

## 1. Authentication, Onboarding & Projects

### 1.1 Sign-In & Session Lifecycle
- [x] Username/password login (`POST /auth/login`) with non-HTTPS warning
- [x] TOTP 2FA verification (`POST /auth/2fa/login`)
- [x] Multi-server session persistence, server switching, and server removal with server-side token revocation (`POST /auth/logout`)
- [ ] **2FA backup code mode** on the 2FA login screen: toggle between 6-digit authenticator auto-submit and `0000-0000` backup code input
- [ ] **Unreachable-server recovery screen** when `/auth/me` fails due to network outage (distinct from `401` session expiry), with one-tap Retry

### 1.2 First-Run Instance Onboarding Wizard (`/onboarding`)
- [ ] Detect `GET /onboarding/status` after sign-in; when `!completed && can_setup`, route to a resumable 12-step mobile onboarding flow (`PATCH /onboarding/progress`, `POST /onboarding/complete`):
  1. **Instance setup**: instance name, timezone (`PATCH /instance-settings`), change initial password (`POST /auth/change-password`)
  2. **Two-factor authentication**: optional TOTP setup (`/auth/2fa/*`)
  3. **Operating mode**: Bug bounty vs Corporate (`PATCH /instance-settings`)
  4. **Data & retention**: worker queue health (`GET /health/queues`), dataset downloads (`GET /datasets`, `POST /datasets/{kind}/sync`), threat-intel nightly sync (`GET/PUT /threat-intel/auto-sync`), scan/screenshot/body retention (`PATCH /instance-settings`)
  5. **Bug bounty platforms** *(bug-bounty mode)*: connect platform credentials (`GET /api-keys/providers`, `POST /api-keys`, `POST /api-keys/{id}/test`, `DELETE /api-keys/{id}`), sync programs (`POST /bounty-programs/sync`), sync interval (`GET/PUT /bounty-programs/settings`)
  6. **Provider API keys**: grouped external recon provider keys (`POST /api-keys`)
  7. **Out-of-band callback server (OAST)**: mode, domain, token, accept-for-every-scan toggle, test (`GET/PATCH /oast`, `POST /oast/test`)
  8. **Outbound proxy**: single proxy or bulk proxy URL list, test, set default (`POST/PATCH /proxies`, `POST /proxies/{id}/test`, `POST /proxies/{id}/set-default`)
  9. **AI analysis**: enable switch, provider, URL, key, model, feature switches (`GET /ai/status`, `GET /ai/catalog`, `GET/PUT /onboarding/ai`)
  10. **Notification channels**: Slack/Discord/Telegram/Teams/Email/Webhook setup, test delivery, event categories, minimum severity (`POST /notification-channels/test`, `POST/PATCH /notification-channels`)
  11. **Create first project**: project name (`POST /projects`)
  12. **Summary & complete**: status checklist + `POST /onboarding/complete`

### 1.3 Projects
- [x] List & select projects (`GET /projects`)
- [ ] **Create project modal** (`POST /projects`) in `ProjectSwitcher` and empty-projects state when `user.is_superuser || user.can_create_projects` (enforcing max name length counter)
- [ ] **Mandatory Create-First-Project prompt** for admins when onboarding is complete and zero projects exist

---

## 2. Dashboard (`/dashboard`)

- [x] Window selector (`7d`, `14d`, `30d`)
- [x] Readiness worker warning (`GET /dashboard/readiness`)
- [x] Core stat cards, severity bar, surface totals, "Act on first" queue, recent activity (`GET /dashboard/overview`, `GET /dashboard/activity`)
- [x] **Dashboard Scope Bar**: filter entire dashboard by multi-target, organization, and tag
- [ ] **Quick-action header toolbar**: Add target modal, Launch scan modal (pre-filled with scoped targets), and inline "Ask a question" bar (`GET /ask/estate/status` -> opens Ask with scope)
- [ ] **First-run empty-project launcher**:
  - Readiness strip with **Nuclei template sync** trigger (`POST /vuln-templates/sync`)
  - Inline target + engine quick-launcher
- [ ] **Widget customization**: show/hide widgets, restore hidden widgets from tray, reset layout (persisted per user/device)
- [ ] **Estate & Findings widgets**:
  - **Headline banner** with deep links to critical findings and newly discovered web assets
  - **Surface against risk card + full sheet** (`GET /dashboard/surface-risk`): filter targets, org/tag selects, severity multi-select, sort by findings/actionable/live web assets/name, tap to scope or jump to target assets/findings
  - **Changes widget**: per-dimension selector + newly added deep link (`GET /dashboard/discovery`)
  - **Findings trend chart** (severity over window) & **Findings kanban/status board** (Open, Confirmed, False positive, Risk accepted)
  - **Exploitation widget**: Known Exploited (KEV), Public Exploit, Ransomware, EPSS Re-ranked tiles + EPSS moves chart (`GET /threat-intel/status`, `GET /threat-intel/changes`), each opening a **Threat-Intel Signal Sheet** (`GET /threat-intel/signal/{kind}`)
  - **Evidence widget** (proven findings & severity breakdown)
  - **Top Exposures widget** (`POST /interest/project`, top 6)
  - [x] **Geo distribution widget** (`GET /ips/facets` country links)
- [ ] **Mode-specific widgets**:
  - *Bug-bounty mode*: **Programs** (`GET /dashboard/programs`), **Watches**, **Connectors / Browsing**
  - *Corporate mode*: **Certificates**, **Hygiene** (`GET /subdomains/hygiene`), **Domain posture** (`GET /domain-posture/project`), **Ownership** (Takeover candidates, Spoofable domains, Expiring domains, Candidate targets with one-tap Add Target, Unmonitored targets with Schedule modal, Stale targets)
- [ ] **Composition & Scanning widgets**:
  - Scan runs summary (with failed runs link), Software (`GET /software/facets`, `/software/coverage`), Services including `is:sensitive`, Tech (`GET /subdomains/facets`), AI services (`GET /ports/ai`), Hosting (`GET /subdomains/hosting`), Shared infrastructure (`GET /subdomains/correlation-graph`)

---

## 3. What's New (`/whats-new`)

- [x] Period tabs (`Since last visit`, `24h`, `7d`, `30d`), grouped timeline cards, and `Caught up` (`POST /whats-new/seen`)
- [x] Unseen header badge (`GET /whats-new/unseen`)
- [ ] **Activity & Day-Range Strip**: interactive daily event/severity bar to pick a single date or `day`..`day_to` range
- [ ] **Rich timeline filters**:
  - Signal filter (`critical`, `high`, or specific kinds: `finding`, `program`, `scope`, `out_of_scope`, `bounty_table`, `rules`, `cert_host`, `target`)
  - Source filter (`All`, `My targets`, `Bounty Hub`)
  - Target picker, Program picker, Ring toggle (`engaged` vs `library`), and debounced text search (`q`)
  - Active filter chips with Clear
- [ ] **Per-row & bulk actions on timeline items**:
  - Run group: Open new findings in scan, Compare with previous run (`CompareSheet`), inline expandable finding list opening Finding Detail
  - Scope / Program items: Add target / Import N scopes (`POST /bounty-programs/{p}/{h}/import`), Watch program, Open external program
  - Cert host items: Probe, Scan now, Mute/Unmute host (`POST /bounty-programs/watches/{id}/hosts/{hid}/mute`)
  - Out-of-scope items: Delete target confirmation
  - Multi-select bar: Add N targets, Mute/Unmute N hosts
- [ ] **Visual Changes Tab** (`GET /whats-new/visual`):
  - Distance histogram slider (`0..64`) and "Silent redeploys" toggle
  - Before/after screenshot pair cards with changed-field badges
  - **Visual Compare Modal**: side-by-side / swipe / tap-hold "Before vs After" screenshot comparator, Previous/Next navigation, Open target, and Scan now

---

## 4. Targets, Organizations, Tags & Enrichment (`/targets`)

### 4.1 Targets List
- [x] Paginated target list (`GET /targets`), search, single target creation (`POST /targets`) with live validation (`POST /targets/validate`)
- [ ] **Estate Tray** at top of Targets: untracked discovered domains (`GET /targets/estate`) with triage (`PATCH /targets/estate/triage`) and Add as Target
- [ ] **Signal Strip & Target Type Tabs**:
  - Signal chips (`expiring`, `attention`, `enriching`, `enriched`, `monitored`, `unscanned`, `stale`, `critical`, `high`, `medium`) via `GET /targets/stats` & `GET /targets/counts`
  - Type tabs (`All`, `Domain`, `IP`, `CIDR`, `URL`, `ASN`)
- [ ] **Filters, Sorting & Saved Views**:
  - Multi-select Organization filter (`GET /organizations`) and Tag filter (`GET /tags`)
  - Sort by Last updated, Name, Type, Expiry, Enrichment (asc/desc)
  - Locally persisted Saved Views (save, apply, delete)
- [ ] **Import & Export**:
  - **Import Targets Sheet**: bulk newline/paste (`POST /targets/validate/batch`, `POST /targets/bulk`), JSON import (`POST /targets/import/json`), CSV file upload with org/tag assignment (`POST /targets/import/csv`)
  - **Export current target view** to CSV or JSON
- [ ] **Target Row Enhancements & Quick Dialogs**:
  - Inline rename (`PATCH /targets/{id}`), org/tag assignment sheets (`organizationsApi`, `tagsApi`), severity sparkline/chips, asset & delta counts
  - Quick badges opening **WHOIS Sheet** (`GET /tools/whois/records/{id}`, correlations), **DNS Sheet** (`GET /targets/{id}/dns`), **BGP Sheet** (`GET /targets/{id}/bgp`, add prefix/ASN as target), and **ViewDNS reverse-IP/NS/WHOIS lookups** (`GET /tools/viewdns/*`)
  - Per-row action sheet: Open latest run, Compare with previous, Scan, Schedule scan, Scan history, Re-run enrichment (`POST /targets/{id}/{dns|whois|bgp|infostealer|hunter|hibp}/refresh`), Delete target (`DELETE /targets/{id}`)
- [ ] **Multi-Select & Select-All-Matching Bulk Bar** (`GET /targets/ids`):
  - Scan N targets, Bulk Enrich (`POST /targets/enrich/bulk`), Bulk Tag (`POST /targets/tags/bulk`), Bulk Organization (`POST /targets/organizations/bulk`), Bulk Delete
- [ ] **Organization & Tag Management** (create/rename/recolor/delete organizations and tags via `/organizations/*` and `/tags/*`)

### 4.2 Target Detail (`/targets/[id]`)
- [x] Basic target card, org/tag badges, Start scan button, dimension shortcut buttons, recent scans list
- [ ] **Header controls**: inline display-name edit, org/tag editors, enrichment status badges (with 2.5s polling while enriching), Cancel running scan, Generate Report (`GenerateReportDialog`), Refresh enrichment, Export JSON/CSV, External lookup links, Delete target
- [ ] **Full 9-Tab Target Detail**:
  1. **Overview**: surface strip (`GET /targets/{id}/summary`), Estate tray (`GET /targets/{id}/estate`), Lookalike domains tray & triage sheet (`GET /lookalikes/target/{id}`, `PATCH /lookalikes/triage`), Reachability/Findings/Posture cards, Composition cards, WHOIS/DNS/BGP identity cards, Bounty Programs (`GET /targets/{id}/programs`), **Monitoring toggles** (`seed_scans`, `new_checks`), **Seeds manager** (`GET/PUT /targets/{id}/seeds`, `DELETE /targets/{id}/seeds/{seedId}`), Activity & Runs
  2. **Web Assets**: full scoped web-assets explorer
  3. **DNS**: A/AAAA/CNAME/MX/NS/TXT/SOA records + Refresh (`GET /targets/{id}/dns`, `POST /targets/{id}/dns/refresh`)
  4. **WHOIS**: registrant, registrar, dates, nameservers, reverse correlations (`GET /tools/whois/correlations/target/{id}`) + Refresh
  5. **BGP**: ASN, prefixes, peers, country + add prefix/ASN as target + Refresh (`GET /targets/{id}/bgp`)
  6. **Infostealers**: compromised host/credential hits (`GET /targets/{id}/infostealer`) + Refresh
  7. **Emails**: discovered emails (`GET /targets/{id}/emails`), employees (`GET /targets/{id}/employees`), HIBP breaches (`GET /targets/{id}/email-breaches`) + Hunter.io & HIBP Refresh
  8. **Cloud Storage**: discovered S3/GCS/Azure buckets (`GET /cloud-storage/target/{id}`) with `All` / `Open access` tabs and triage (`Confirmed`, `Ignored`, `Open` via `PATCH /cloud-storage/triage`)
  9. **Notes**: target-scoped notes list & composer (`/notes`)

---

## 5. Scans, Rescans, Compare & Exports (`/scans`)

### 5.1 Scans List & Launch
- [x] Status filter tabs, text search, scan list, and basic launch modal (target, engine, intensity via `POST /scans/batch`)
- [ ] **Rich Scan Stats & Trend Header**: window scan count, active/queued/paused breakdown, severity filter chips, daily scan history bar/brush (`GET /scans/stats`, `GET /scans/trends`, `GET /scans/daily`)
- [ ] **All Scans vs Latest-per-Target toggle** (`GET /scans/latest` / `latest=true`) with expandable prior runs
- [ ] **Query DSL & Facets**: full scan query bar (`status:`, `engine:`, `tag:`, `severity:`, `is:added`, `is:partial`), Tag & Engine dropdowns, date range filter, sort by Findings/Duration/Started, Saved Views
- [ ] **Cancel All Unfinished Scans** (`POST /scans/cancel-all`) with confirmation
- [ ] **Row & Bulk Actions**:
  - Row brief tabs (Findings, Changes, Coverage, Engine)
  - Compare with previous, Pause/Resume/Cancel, Rescan, Assign Scan Tags (`GET /scan-tags`, `POST /scan-tags/assign`), Delete (`DELETE /scans/{id}`)
  - Bulk Compare (2 runs), Bulk Tag, Bulk Rescan, Bulk Cancel, Bulk Delete
- [ ] **Full Launch & Focused Rescan Sheet**:
  - Multi-target selection, Scan Context picker (`GET /contexts`), pre-launch preview (`POST /scans/preview`), intensity & stage overrides
  - Focused rescan builder (`GET /scans/rescan/schema`, `POST /scans/rescan/preview`, `POST /scans/rescan`) for re-checking specific hosts, IPs, ports, or templates

### 5.2 Scan Detail (`/scans/[id]`)
- [x] Status header, Pause/Resume/Cancel, Summary counts, Stages list (`GET /scans/{id}/activities`), Live SSE events feed
- [ ] **Header additions**: queue position, Source IP badge, editable Scan Tags, Compare button (`GET /scans/{id}/comparable`), Generate Report button, Rescan button, Export all dimensions (CSV bundle via `/exports`), Open target _Shipped: Compare and Export buttons. Remaining: queue position, Source IP badge, scan tags, Generate Report, Rescan, Open target._
- [x] **Stage Command Inspector**: tap any stage in Stages to inspect executed tool commands, exit codes, durations, and output (`GET /scans/{id}/commands?activity_id`, `GET /scans/{id}/commands/{cid}`)
- [ ] **Full Scan Detail Tabs**:
  - **Overview**: Hero, Attention, Posture (`GET /domain-posture`), Composition, Hosting (`GET /subdomains/hosting`), Hygiene (`GET /subdomains/hygiene`), Exposure (`GET /ports/exposure`, `/ports/origins`), Structure (`GET /endpoints/structure`), Vulnerabilities (`GET /vulnerabilities/overview`), Estate & Lookalike trays
  - **Exposures**: scan-scoped interesting assets (`POST /interest/scan/{id}`) with AI Judgement & Rule suggestions
  - **Web Assets, Endpoints, Services, IP Addresses, Vulnerabilities, Software, Secrets** (with `is:new` quick toggle and "Across all targets" jump)
  - **Cloud Storage** (`GET /cloud-storage?scan_id`)
  - **Correlation Graph**: interactive mobile host/IP/ASN/cert relationship explorer (`GET /subdomains/correlation-graph`, `GET /subdomains/correlation?name`)
  - **Notes** (`/notes?scan_id=`)

### 5.3 Compare Runs (`/scans/compare`)
- [ ] **Baseline vs Current run selector** + Swap button (`GET /scans/compare?current&baseline`, `GET /scans/{id}/comparable`) _Shipped: baseline picker with the server default. Remaining: Swap._
- [x] **Summary banner** (delta counts, elapsed time between runs, verdict)
- [ ] **Ledger Mode**: dimension tabs (`All` + 7 dimensions), change-verb filter (`appeared`, `changed`, `disappeared`, `unconfirmed`, `unchanged`), paginated rows (`GET /scans/compare/rows`), and step-through **Change Detail Sheet** _Shipped: dimension chips, verb tabs, paged rows, change sheet. Remaining: an `All` tab and step-through navigation._
- [ ] **Diff Mode**: unified text diff viewer (`GET /scans/compare/diff`) with share/download _Shipped: share the unified diff as a file. Remaining: an in-app viewer._
- [ ] **Rescan Changed Assets** action directly from comparison

### 5.4 Exports Manager (`/exports`)
- [x] Export creation sheet (CSV, JSON, TXT; optional request/response bodies on vulnerabilities) via `POST /exports`
- [x] Past exports drawer (`GET /exports`, `GET /exports/{id}`): status polling, Download & Share (`/exports/{id}/download`), Rerun (`POST /exports/{id}/rerun`), Delete (`DELETE /exports/{id}`)

---

## 6. Surface Explorer, Result Dimensions & Detail Sheets (`/surface`)

### 6.1 Shared Result Explorer Capabilities (All 7 Dimensions)
- [x] Surface overview (`GET /surface/overview`) + infinite-scroll search for all 7 dimensions + query string bar
- [ ] **Query Bar Autocomplete & Syntax Help**: token suggestions, field/value completions (`GET /subdomains/tech`, facets), recent queries, and syntax reference sheet
- [ ] **Facet & Signal Filter Sheet**: per-dimension facets, quick boolean signal chips, suggested filters, active filter pills _Shipped: per-dimension facets and active filter pills. Remaining: quick signal chips._
- [ ] **Sort, Group-By & View Modes**: sort picker, server-side grouping (`.../search/groups`) with drill-down, coverage strip showing scans that skipped the dimension _Shipped: sort, server-side grouping with drill-down. Remaining: coverage strip._
- [ ] **Selection & Bulk Actions**: multi-select rows, Copy (URLs/hosts/IPs/CVEs/template IDs), Hide (`-field:value`), Export selected, Delete results (`POST /surface/delete`, `delete` feature), Rescan matching/selected, Send to Proxy (`burp` feature), **Create Tripwire from Query** (`tripwires` feature) _Shipped: multi-select, Copy, Hide, Export selected, bulk triage on findings. Remaining: Delete, Rescan, Send to Proxy, Tripwire from query._
- [ ] **Detail Sheet Navigation**: Previous/Next row stepping, attach/view **Notes**, and **Send to Proxy** confirmation

### 6.2 Dimension-Specific Views & Detail Sheets
- [ ] **Web Assets** (`/subdomains/*`, `/http-assets/{id}`):
  - Views: **List** (HTTP status class tabs), **Screenshot Gallery** (`POST /subdomains/search/renders`, group identical pages), **Timeline** (`POST /subdomains/timeline`: New, Gone, Changed, Ephemeral, Flapping, Attribute changed), **Screenshot Diffs** (`POST /subdomains/timeline/renders`)
  - Hygiene & Domain Posture summary sheets
  - **Web Asset Detail Sheet**: CDN/WAF/TLS/wildcard/private-IP badges, Open in browser, and tabs **Overview**, **Ask** (AI), **HTTP** (headers/body/redirects), **Services**, **Related**, **Host Structure** (`HostStructureDialog`), **Re-checks** (`GET /scans/{id}/rechecks`)
- [ ] **Vulnerabilities** (`/vulnerabilities/*`):
  - Views: **Findings**, **Checks** (grouped by template), and **Timeline** (`POST /vulnerabilities/timeline`: Lifespans & By-Check matrix over 10/25/50 scans)
  - Review state tabs (`Active`, `Open`, `Confirmed`, `False positive`, `Risk accepted`, `All`) + Bulk Triage (`POST /vulnerabilities/triage/bulk` with reason)
  - **Finding Detail enhancements** (expanding `app/finding/[id].tsx`):
    - [x] Overview facts, CVSS/EPSS/KEV, description/impact/remediation, extracted results, curl copy, request/response, references, single-finding triage
    - [ ] **Ask Tab**: per-finding conversational AI analyst (`GET/POST /ask/threads*`, `/ask/brief/*`) with starter prompts and trace peek
    - [ ] **Investigate Tab**: agentic verification brief & streamed investigation run (`GET /investigate/brief`, `POST /investigate/run`, approve/decline plans via `POST /investigate/approve` & `/decline`)
    - [x] **Evidence & Same-Check Tabs**: corroboration details and sibling affected hosts (`POST /vulnerabilities/search/issues`)
    - [x] **Intel Tab**: CVE/KEV/EPSS/exploit intelligence (`GET /threat-intel/finding/{vulnId}`)
    - [ ] **Actions**: File Issue (`FileIssuesDialog`), Focused Rescan of this check, Send to Proxy, Show in Host Structure
- [ ] **Endpoints** (`/endpoints/*`):
  - Views: **Per-Web-Asset Tree/Outline** (`POST /endpoints/tree`, `/tree/hosts`, `/tree/leaves`), **Across Web Assets**, and **Flat List**
  - Content-class tabs (`All`, `Pages`, `API`, `Scripts`, `Data`, `Documents`, `Archives`, `Styles`, `Images`, `Media`, `Other`) + `Hide static`, `Gone since previous scan` (`POST /endpoints/gone`), `Browsed`/`Not browsed`, and **Verify endpoints** (`POST /endpoints/verify`)
  - **Endpoint Detail Sheet** (`GET /endpoints/{id}`): Location, Interest signals, Evidence, Parameters, Response headers/body, Copy curl, Show in structure
- [ ] **Services / Ports** (`/ports/*`):
  - Views: **Table** (class tabs `All`, `Web`, `Remote access`, `Data store`, `Mail`, `Infrastructure`, `Other`) and **Timeline** (`POST /ports/timeline`: By Address & By Port)
  - **Service Detail Sheet**: banner/product/TLS details, HTTP service link, IP/ASN info, and web assets on the same address
- [ ] **IP Addresses** (`/ips/*`):
  - Tabs (`All`, `Open ports`, `Responding`, `No response`), IPv4/IPv6/CDN/Sensitive signals
  - **IP Detail Sheet**: ASN/BGP/geo network card, open ports list, and hosted web assets
- [ ] **Software CVEs** (`/software/*`):
  - Severity tabs, confidence/KEV/cross-checked filters
  - **Software Detail Sheet**: Overview (version evidence, fixed version, CPE, CVE link) and **Ask** tab
- [ ] **Secrets** (`/secrets/*`, gated on `secrets`):
  - State tabs (`All`, `Exposed`, `Public`, `Expired`), quick filters (`Exposed`, `New`, `Cloud`, `Emails`, `On many web assets`), Group-by
  - **Secret Detail Sheet** (`GET /secrets/{id}`): masked/unmasked value copy, decoded payload, surrounding context snippet, sightings across assets, verification state

---

## 7. CVE Corpus & Exposures

### 7.1 CVEs (`/surface/cve` & `/surface/cve/[cve]`)
- [ ] **CVE List Screen** (`GET /cves`): search (direct jump on exact CVE ID), severity tabs with counts, Evidence/KEV/Ransomware filters, sort by Exploitation Rank/CVSS/EPSS/Published, corpus-not-ready banner
- [ ] **CVE Detail Screen** (`GET /cves/{cve}`): CVSS, published/updated dates, expandable description, exploitation panel (rank, signals, EPSS score & percentile, CISA KEV added/due dates & required action, NVD external link), dwell time, affected targets & locations list

### 7.2 Exposures (`/exposures`)
- [ ] **Exposures Tab** (`POST /interest/project`, `GET /interest/catalog`):
  - Band tabs (`All` + catalog bands), Reason/Source/Hostname filters, sort by Exposure score or Hostname
  - Scan-level **Judge with AI** (`POST /interest/scan/{id}/judge`) and AI **Rule Suggestions** (`POST /interest/scan/{id}/suggestions`)
  - Exposure Detail Sheet (signals, observations, Open in Web Assets, Dismiss) + single/bulk Dismiss (`POST /interest/dismiss`, `/interest/dismiss/bulk`)
- [ ] **Rules Tab** (`GET/POST /interest/rules`, `PATCH/DELETE /interest/rules/{id}`, `POST /interest/rules/preview`):
  - Flagged keywords editor
  - Custom rules list with enable toggle, live query preview editor, and delete
- [ ] **Dismissed Tab** (`GET /interest/dismissals`, `DELETE /interest/dismissals/{id}`): review and restore dismissed exposures

---

## 8. Automation & Tripwires

### 8.1 Scan Engines (`/automation/engines` & `/automation/engines/[id]`, `scan_setup`)
- [ ] **Engines List**: search, sort (Recently used, Name, Most used), Built-in badge, stage summary, Run, Duplicate (`POST /engines/{id}/duplicate`), Import YAML (`POST /engines/import`), Export YAML (`GET /engines/{id}/export`), New engine (`POST /engines`), single & bulk Delete (`DELETE /engines/{id}`)
- [ ] **Engine Editor**:
  - Rename, Passive/Normal/Aggressive intensity toggle, **Transport/Rates Sheet** (threads & RPS per tool), **Tool Args Sheet** (admin editable)
  - **Stages view**: enable/disable stages (`GET /engines/catalog`), expand stage options, wordlists & custom template pickers
  - **YAML / Pipeline / Resolved / Diff tabs**: mobile code editor/viewer with live `POST /engines/preview`, format/copy/export, and unsaved-changes guard (`PATCH /engines/{id}`)

### 8.2 Scan Schedules (`/automation/schedules`, `scan_setup`)
- [ ] **Schedules List** (`GET /schedules`): timezone-changed warning badge, Run now (`POST /schedules/{id}/run-now`), Pause/Resume (`/pause`, `/resume`), Edit, single & bulk Delete
- [ ] **Schedule Modal/Screen** (`POST/PATCH /schedules`): name, multi-target picker, engine, context, and 4 cadence modes (**Daily at**, **Interval**, **One-off**, **Cron**)

### 8.3 Scan Contexts (`/automation/contexts` & `/automation/contexts/[id]`, `scan_setup`)
- [ ] **Contexts List** (`GET /contexts`): starter templates (`Authenticated application`, `Program scope`, `Low impact`, `No overrides`), search, sort, Run, Duplicate (`POST /contexts/{id}/duplicate`), single & bulk Delete
- [ ] **Context Editor** (`POST/PATCH /contexts`):
  - Description
  - Authentication (None, Bearer, Basic, Custom Header, Cookie, API Key + extra headers)
  - Rate limiting (global & per-tool overrides, thread/timeout multipliers)
  - Scope (included subdomains; excluded subdomains, paths, IPs/CIDRs)
  - Runtime (HTTP protocol, follow redirects)
  - Proxy picker (admin `GET /proxies`) & precedence preview

### 8.4 Tripwires (`/tripwires`, `tripwires` feature)
- [ ] **Tripwires List** (`GET /tripwires`): tabs (`All`, `Fired in N days`, `Paused`), starter template sheet (`GET /tripwires/catalog`), enable toggle, Pause/Resume, Edit, Delete
- [ ] **4-Step Tripwire Wizard** (`When -> If -> Then -> Review`):
  - Trigger timing + target/org/tag scope
  - Condition builder (daily source condition with `POST /tripwires/daily/preview`, or dimension query condition with `POST /tripwires/preview`)
  - Actions: notification channel picker and/or automatic focused scan stage trigger
  - Review: name, backtest preview (`POST /tripwires/backtest`), enable switch
- [ ] **Tripwire Run History Sheet** (`GET /tripwires/{id}/runs`, `/runs/counts`, `GET /tripwires/runs/{runId}`): `Fired` / `Not fired` / `All` tabs with links to the scan and matched items

---

## 9. Ask — Conversational Estate & Scan Analyst (`/ask`, `ai` feature)

- [ ] **Ask Landing Screen**:
  - Scope bar (targets/org/tag) + optional Scan picker (`GET /ask/estate/scans`)
  - Question composer with **Intelligent** mode toggle, Stop button, and starter prompts (`GET /ask/estate/starters`)
  - Recent threads & Thread History sheet (`GET /ask/estate/threads`, `DELETE /ask/estate/threads/{id}`)
  - AI-off state (`GET /ask/estate/status`) with link to AI Settings for admins
- [ ] **Streaming Thread Screen** (`POST /ask/estate/threads`, streamed `POST /ask/estate/threads/{id}/messages`):
  - Fold/expand turns, thread metadata sheet (scope, targets, model, token/cost spend)
  - Structured result blocks (`GET .../blocks`, paginated `GET .../blocks/{bid}?offset`) with **Edit block query** (`PUT .../blocks/{bid}/query`), Copy query, Group, and **"Ask about this"** row/block pinning
  - Suggested follow-up chips

---

## 10. Bounty Hub & Platform Reports (`/bounty-hub`, `bounty_hub` + `bug_bounty` mode)

- [ ] **Bounty Hub Home**:
  - Sync summary header, admin "Refresh all platforms" (`POST /bounty-programs/sync`, `/sync-feed`), Bounty Settings sheet (`GET/PUT /bounty-programs/settings`)
  - **Watching Tab** (`GET /bounty-programs/watches`): active program watches, new hosts, alerts, scope changes, last cert -> opens **Watch Sheet** (Pause/Resume, Settings, Stop watching, **Hosts** tab with state filters/search/mute via `POST .../mute`, and **Activity** tab)
  - **Programs Tab** (`GET /bounty-programs`, `/vocabulary`): search, platform/visibility/type/state/scope/joined filters, sort -> opens **Program Sheet** (`GET /bounty-programs/{p}/{h}`, scope tabs, admin sync, Watch dialog `POST /{p}/{h}/watch` with `POST /watches/validate-query`, and multi-scope **Import as Targets** `POST /{p}/{h}/import`)
  - **Updates Tab** (`GET /bounty-programs/events`, `POST /bounty-programs/events/seen`): scope/program change feed
- [ ] **Platform Reports Screen** (`/bounty-hub/[platform]`, `GET /bounty-reports/{p}*`, `POST /bounty-reports/{p}/sync`):
  - Severity & monthly payout/submission charts, stage tabs (`All`, stages, `Paid`), `Reports` vs `By program` toggle, expandable report timeline, open external report

---

## 11. Arsenal & Global Toolbox (`/arsenal` & Toolbox)

- [ ] **Arsenal — Nuclei Checks Tab** (`/vuln-templates/*`):
  - Search & facets (Severity, Check set, Origin, New, Needs callback), stats strip, enable/disable toggle (`PATCH /vuln-templates/{id}`)
  - Template YAML viewer/editor sheet (`GET/PUT /vuln-templates/{id}/source`), admin Sync (`POST /vuln-templates/sync`), Upload `.yaml`/`.yml` (`POST /vuln-templates/upload`), single/bulk custom template delete
  - **Callback Server (OAST) Sheet** (`GET/PATCH /oast`, `POST /oast/test`, `POST /oast/reset`)
- [ ] **Arsenal — Wordlists Tab** (`/wordlists/*`):
  - Kind tabs, preview first N lines sheet (`GET /wordlists/{id}/preview`), admin file upload (`POST /wordlists`), single/bulk delete
- [ ] **Arsenal — Threat Intel Tab** (`/threat-intel/*`):
  - Feed status cards (NVD, CISA KEV, EPSS, etc.), nightly auto-sync toggle (`PUT /threat-intel/auto-sync`), manual Sync (`POST /threat-intel/sync`)
- [ ] **Global Toolbox Sheet** (`toolbox` feature, `/toolbox/*`):
  - Searchable ad-hoc recon/lookup tool catalog (`GET /toolbox/catalog`), dynamic parameter form, Run (`POST /toolbox/run`), structured output viewer, and Recent Runs history (`GET /toolbox/runs`, `GET /toolbox/runs/{id}`, `DELETE /toolbox/runs`)

---

## 12. Reports, Notes, Issue Trackers, Connectors & Remote Control

### 12.1 Reports (`/reports`, `reporting` feature)
- [ ] **Reports Tab** (`GET/POST /reports`, `DELETE /reports/{id}`, `POST /reports/{id}/retry`):
  - Generate Report sheet (Scan or Target, Template or Standard sections, Theme, Formats, AI executive narrative & AI per-finding explanations with `POST /reports/estimate` call counter)
  - In-app **PDF Preview** (`GET /reports/{id}/preview`) + multi-format Download & Share (`GET /reports/{id}/download?format`)
- [ ] **Templates Tab & Template Builder** (`GET/POST /reports/templates`, `PATCH/DELETE /reports/templates/{id}`):
  - Duplicate/create/edit templates across Sections, Look, Branding, Narrative, and Document settings
- [ ] **Themes, Typefaces & Branding Tabs** (`/reports/themes/*`, `/reports/fonts/*`, `GET/PUT /reports/defaults`) for admin customization

### 12.2 Notes (`/notes`)
- [ ] **Project Notes Hub** (`GET /notes`, `GET /notes/facets`, `GET /notes/tags`):
  - Filter by Target, Asset type, Asset, Scan, Tag, Author, Status (Open/Resolved), Triage; bulk delete
  - **Note Sheet & Contextual Composer** (`POST /notes`, `PATCH /notes/{id}`, `DELETE /notes/{id}`): create/edit markdown notes with tag autocomplete, resolve/reopen, and jump to linked target/scan/asset

### 12.3 Issue Trackers (`/issue-trackers`, `issues` feature + admin setup)
- [ ] **Issues Tab** (`GET /issues`, `POST /issues/{id}/retry`, `/refresh`, `DELETE /issues/{id}`): view filed Jira/GitHub/GitLab issues, open external ticket, retry, refresh status, unlink
- [ ] **File Issues Sheet** (`POST /issues/plan`, `POST /issues`): file single or bulk findings with tracker/route selection and grouping preview
- [ ] **Trackers & Routes Tabs** (admin: `/issue-trackers/*`, `/issue-trackers/routes*`): connect/test/edit Jira Cloud, Jira Data Center, GitHub Issues, GitLab Issues, and configure per-target routing rules

### 12.4 Proxy Connectors — Burp Suite (`/connectors`, `burp` feature + admin setup)
- [ ] **Traffic Candidates Queue** (`GET /connectors/{id}/candidates`): tabs (`Missed by scans`, `Flagged`, `Out of scope`, `All requests`, `New domains`), inspect request/params sheet, Send to Proxy (`POST .../handoff`), Scan selected URLs (`POST .../scan`), Ignore (`POST .../candidates/state`)
- [ ] **Discovered Domains**: Add as target (`POST .../discovered/add`) or Dismiss (`POST .../discovered/dismiss`)
- [ ] **Admin Connector Lifecycle**: connect, rotate token, pause/resume, capture settings, disconnect (`/connectors/*`)

### 12.5 Remote Control — Telegram Bot (`/remote-control`, `remote_control` feature)
- [ ] **Bot Status & Commands**: view command reference (`GET /remote-control/channels/{ch}/commands`), listener status
- [ ] **Admin Pairing & Chat Management**: connect/disconnect bot token, approve/block pending pairing codes (`/pending/*`), edit chat project/access ceiling or revoke (`/chats/*`), inspect command call log (`/calls`)

---

## 13. User Profile & Instance Settings

### 13.1 Profile (`/profile`)
- [x] Read-only user identity & granted features display (currently in More / About)
- [ ] **Account Security**:
  - Change username (`POST /auth/change-username`)
  - Change password (`POST /auth/change-password`)
  - **Two-Factor Authentication management**: check status (`GET /auth/2fa/status`), enroll authenticator with QR code + manual secret + verification + backup codes copy/save (`POST /auth/2fa/setup`, `POST /auth/2fa/verify`), and disable 2FA (`POST /auth/2fa/disable`)
- [ ] **Personal Access Keys** (`api_access` feature, `GET/POST /access-keys`, `DELETE /access-keys/{id}`): create scoped API keys with expiry, one-time key + sample `curl` copy sheet, revoke keys
- [ ] **In-App API Reference** (`GET /reference`): browseable endpoint groups, parameters, request schemas, and `curl` examples
- [ ] **Navigation / Tab Customization**: customize pinned tabs / More menu ordering

### 13.2 Instance Settings (`/settings/*`)
- [ ] **General** (`GET/PATCH /instance-settings`, read-only for non-admins, editable for admins):
  - Instance name, timezone, operating mode (`bug_bounty` / `corporate`)
  - Scanning defaults (concurrency, cert re-checks, infostealer/Hunter/HIBP enrichment toggles, record source IP, replay KEV findings)
  - Data retention windows + Update check (`GET /updates`, `POST /updates/check`)
- [ ] **Users** *(admin, `/users/*`)*: list users, Add user, Edit project membership (`PUT /users/{id}/projects`) & feature grants, toggle admin/member role, enable/disable account, view/revoke user access keys, delete user
- [ ] **Proxies** *(admin, `/proxies/*`)*: rotating public proxy pool (`POST /proxies/ensure-rotating`, `POST /proxies/{id}/fetch`), add/edit/test/set-default/enable/delete outbound proxies
- [ ] **Notification Channels** *(admin, `/notification-channels/*`)*: configure, test, enable/disable, and delete Slack, Discord, Telegram, Teams, Email, and Webhook delivery channels
- [ ] **External API Keys** *(admin, `/api-keys/*`)*: list recon/bounty provider keys, set/replace, reveal (`GET /api-keys/{id}/reveal`), test (`POST /api-keys/{id}/test`), enable/disable, remove
- [ ] **AI Providers & Usage** (`/ai/*`, read-only status for members, editable for admins):
  - Master AI toggle, add/edit/test/select LLM provider connections (`POST /ai/models`), per-feature AI toggles (`PATCH /ai/settings`)
  - **AI Usage Sheet** (`GET /ai/calls`, `DELETE /ai/cache`): cost, token & call totals, breakdown by feature, recent call log, clear cached narratives

---

## 14. Security Follow-ups

Found in the final review of the hardening pass and deferred. Each needs an unlikely timing or failure to trigger.

- [ ] **Unsaved rotated pairs dropped on teardown** (`clearMemoryTokens` in `src/store/useSessionStore.ts`, `src/auth/tokenStore.ts`): when the keystore refuses a rotated pair, the only valid pair lives in `unsaved` while SecureStore keeps the revoked one. `clearMemoryTokens()` clears `unsaved` for every server, so a later restore, switch or poll replays the revoked refresh token and the server revokes all of the user's sessions. Scope the clear to the server being ended, and delete the stale stored pair whenever an unsaved one is dropped.
- [ ] **iOS keychain upgrade outside token serialization** (`upgradeAccessibility` in `src/auth/tokenStore.ts`): the one-time delete-and-recreate runs outside `runTokenIo`, the refresh lock and the generation/teardown checks. A concurrent refresh can read the item as missing and sign the user out, or the rewrite can restore a pair that sign-out or a refresh just replaced. Run it inside `runTokenIo`, keep the pair in memory meanwhile, and abort when the generation changed or the session is ending.
- [ ] **Notification tap undoes a newer switch or sign-out** (`follow` in `app/_layout.tsx`): when `switchServer(notifServerId)` returns false because a newer transition superseded it, the fallback switches back to the previous server. Fall back only when that switch failed for lack of a session and no other transition is running.
- [ ] **Background poll acts on a server torn down mid-request** (`src/notifications/poll.ts`): teardown and the active server are checked only before `/notifications` is fetched. A sign-out, removal or switch during the fetch still writes `lastNotified` and announces items. Re-check teardown, the active server and stored tokens after the fetch.
- [ ] **Universal / App Links**: `sanitizeExternalPath` reads the first segment after the scheme as the route, so `https://host/scan/1` would open `/`. Adjust it if App Links or Universal Links are added.

---

## 15. Suggested Phased Implementation Order

1. **Phase 1 — Foundations & Deep Core Recon Parity**: Instance capabilities store, authenticated screenshot/file helpers, Scope Bar, full Result Explorer facets/grouping/detail sheets (Web Assets, Endpoints, Services, IPs, Software, Secrets, Vulnerabilities Evidence/Same-Check/Intel), Scan Stage Command logs, Compare Runs, and Exports.
2. **Phase 2 — Target Intelligence, Exposures & CVEs**: Full 9-tab Target Detail (WHOIS, DNS, BGP, Infostealers, Emails/Breaches, Cloud Storage, Seeds, Lookalikes, Estate), Target bulk ops & CSV/JSON import, CVE Corpus/Detail, Exposures + Custom Rules, and What's New Visual Diffs.
3. **Phase 3 — Automation, Reports & Collaboration**: Scan Schedules, Contexts, Engines viewer/editor, Tripwires wizard & run history, Notes hub & contextual notes, PDF Reports generation/preview, Issue Trackers & File Issue flow, and Global Command/Toolbox sheets.
4. **Phase 4 — AI Workflows, Integrations & Administration**: Estate Ask & Per-Finding Ask/Investigate streaming, Bounty Hub & Watches, Proxy Connectors (Burp), Remote Control (Telegram), Profile Security (2FA setup, password/username, Access Keys), Instance Settings (General, Users, Proxies, Notification Channels, API Keys, AI), and First-Run Onboarding.
