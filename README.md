<p align="center">
  <a href="https://github.com/yogeshojha/rengine"><img src="assets/images/icon.png" alt="reNgine mobile" width="128" /></a>
</p>

<h3 align="center">reNgine mobile: the reNgine 3 companion app</h3>

<p align="center">
  <a href="https://github.com/whiterabb17/rengine3-mobile/actions/workflows/ci.yml"><img src="https://github.com/whiterabb17/rengine3-mobile/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>&nbsp;
  <a href="https://github.com/whiterabb17/rengine3-mobile"><img src="https://img.shields.io/badge/version-v0.1.0-informational?&logo=none" alt="Latest version" /></a>&nbsp;
  <a href="https://github.com/yogeshojha/rengine"><img src="https://img.shields.io/badge/reNgine-3.0.x-blue.svg?&logo=none" alt="Works with reNgine 3.0.x" /></a>&nbsp;
  <a href="https://expo.dev"><img src="https://img.shields.io/badge/Expo-SDK%2054-black.svg?&logo=none" alt="Expo SDK 54" /></a>&nbsp;
  <a href="#building"><img src="https://img.shields.io/badge/platform-Android-green.svg?&logo=none" alt="Android" /></a>
</p>

<h4>What is reNgine mobile?</h4>
<p>
  reNgine mobile is the mobile companion for <a href="https://github.com/yogeshojha/rengine">reNgine 3</a>, the open source attack surface management platform. Watch scans as they run, launch new ones, browse what they found, and get told when something needs you, with the reNgine 3 design and API. It is to reNgine 3 what <code>r3ngine-mobile</code> is to r3ngine.
</p>
<p>
  It talks to your own reNgine 3 server through the normal <code>/api/v1</code> API and needs no server changes. Built with Expo SDK 54, expo-router, React Query and zustand.
</p>

## Documentation

Documentation for reNgine 3 itself is at [rengine.wiki](https://rengine.wiki). The notes on setting up and building this app are below.

## Table of Contents

* [What it does](#what-it-does)
* [Compatibility](#compatibility)
* [Sessions and security](#sessions-and-security)
* [Development](#development)
* [Building](#building)
* [Roadmap](#roadmap)
* [reNgine 3](https://github.com/yogeshojha/rengine)

## What it does

<p align="center"><img src=".github/dashboard-screenshot.png" alt="The dashboard: surface totals, findings by severity and the world map of IP addresses" width="320" /></p>

- **Sign in** with the same account as the web app, including two-factor codes. Save several servers and switch between them without signing out.
- **Projects**: pick a project from the header; every screen follows it.
- **Dashboard**: findings by severity, the "act on first" queue (KEV first), surface totals, recent activity and a rotating world globe of where your IP addresses sit, over 7, 14 or 30 days. A scope bar narrows it to chosen targets, an organization or a tag.
- **Targets**: search, add (with live validation), open a target's results, and start a scan from it.
- **Scans**: filter by state, follow a scan's stages and live events, inspect the commands each stage ran, pause, resume or cancel, launch scans with an engine and intensity, and compare a run with an earlier one.
- **Exports**: export a result list or a whole scan as CSV, JSON, text or a zip, follow its progress, then download and share it.
- **Surface**: web assets, endpoints, services, IP addresses, vulnerabilities, software CVEs and secrets, each searchable with the reNgine query language (`severity:critical is:new`, `port:22`, …) and scoped to a project, target or scan. Filter by facet, sort, group on the server, long-press to select rows to copy, hide, export or triage, and open a detail sheet for any row.
- **Findings**: severity, CVE and KEV, EPSS, CVSS, description, remediation, request and response, a copyable curl command, and triage one at a time or in bulk with a reason. Tabs show the evidence, every finding of the same check, and exploit intelligence.
- **Notifications**: an inbox in the app, plus background checks that raise system notifications while the app is closed.
- **What's new**: changes since your last visit or over a window, and a "caught up" mark shared with the web app.
- **Live updates**: an event stream keeps scans, the dashboard and the inbox current while the app is open.
- **Settings**: light, dark or system theme; notification interval; live updates; server list; about.

Screens and actions respect the account's features: no scan buttons without `scans`, no secrets without `secrets`, no triage without `triage`.

## Compatibility

Works with reNgine **3.0.x** and needs no server changes. The app signs in through the normal `/api/v1/auth/login` endpoint, reads the session cookies the server sets, keeps them in the device's secure storage, and sends the access token as a `Bearer` header. Refreshes rotate the pair exactly like the browser does.

### Server setup

- **Use https.** Outside debug mode reNgine marks its session cookies `Secure`. Point the app at the https address your Caddy proxy serves rather than the bare API port. Plain http works only after you turn on "Allow unencrypted http" for that server, and the app never sends a session to an http server without it.
- **Private CA or own certificate.** If Caddy issues certificates from its own CA, install that CA on the device (Android: Settings, Security, Install a certificate, CA certificate; iOS: install the profile and enable full trust). Android builds trust user-installed CAs by default, and you can bundle a CA into a build with `RENGINE_CA_CERT=/path/to/ca.pem` before `npx expo prebuild -p android`; set `RENGINE_TRUST_USER_CAS=0` to trust only the system and bundled CAs.
- Put the server's address in the app the way you open the web app, for example `rengine.example.com` or `https://10.0.0.5:8443`. A pasted `/api/v1` suffix is ignored.
- A reverse proxy in front of reNgine must pass `Set-Cookie` through on `/api/v1/auth/*`, and must not buffer `/api/v1/events/stream` (server-sent events). For nginx: `proxy_buffering off;` on that location.
- The account needs the features for what it should do in the app (`scans`, `targets`, `triage`, `secrets`). Administrators have them all.

### Sessions and security

- Tokens are stored per server in the Keychain or Android Keystore (`expo-secure-store`), never in plain storage.
- Only one refresh runs at a time, and the app adopts tokens the background task already rotated instead of replaying an old refresh token. reNgine treats a replayed refresh token as theft and revokes all of the user's sessions.
- Signing out or removing a server revokes its tokens on the server and deletes cached rows, screenshots and staged export files.
- A token is only ever sent to the server it was issued by, even while you switch servers.
- Secret values stay masked until you tap Reveal and re-mask when the app backgrounds. Secret, finding and sign-in screens block screenshots, and anything copied from them leaves the clipboard after a minute.
- Links that open the app from outside (`rengine3://...`) can open a screen but cannot carry a project, scope or query.

## Development

Requirements: Node 20+, and Android Studio or Xcode for native builds. The app uses native modules (secure storage, cookie manager, background tasks), so it runs in a development build, not Expo Go.

```bash
npm install
npm run android      # build and install a development build on a device or emulator
npm run ios
npm start            # start Metro for an installed development build
```

Checks:

```bash
npm run typecheck
npm run lint
npm test
```

CI runs all three on every push and pull request.

### Layout

```
app/                 routes (expo-router)
  (auth)/            sign-in and two-factor
  (tabs)/            dashboard, targets, scans, surface, more
  scan/ target/ finding/ surface/ settings/
src/
  api/               axios client, auth, cookies, typed resources
  live/              server-sent events client
  notifications/     background polling and local notifications
  store/             zustand stores (servers, session, project, settings)
  theme/             reNgine 3 design tokens and theme provider
  components/        shared UI
tests/               jest
```

Design tokens in `src/theme/tokens.ts` are converted from the reNgine 3 web app's `app.css`. Use `useColors()` for colours rather than hard-coding them.

## Building

```bash
npm run icons        # render app icons from the logo
npm run build:dev    # debug APK into .build/ with its SHA-256
npm run build:prod   # release APK into .build/
npm run build:eas    # cloud build with EAS (profiles in eas.json)
```

`build:dev` and `build:prod` run Gradle on the generated `android/` project, so run `npx expo prebuild -p android` once first. Release builds are signed with your own key, which the `withReleaseSigning` config plugin reads from the environment when Gradle runs:

```bash
export RENGINE_KEYSTORE_PATH=/path/to/release.jks
export RENGINE_KEYSTORE_PASSWORD=...
export RENGINE_KEY_ALIAS=...
export RENGINE_KEY_PASSWORD=...      # optional, defaults to the store password
npx expo prebuild -p android         # re-applies the plugin after any native config change
npm run build:prod
```

Without these the release build fails. `build:eas` uses the release key held in your EAS credentials instead. `RENGINE_ALLOW_DEBUG_SIGNING=1` signs with the debug key for a local test; never distribute that APK.


## Roadmap

The goal is full screen and UI parity with the reNgine 3 web UI. Everything below is still to build; what is already shipped is listed under [What it does](#what-it-does). The itemised checklist, with the API endpoints each piece uses, is in [`docs/TODO.md`](docs/TODO.md). MCP Agents are left out of the app on purpose.

**Phase 1: foundations and core recon**
- Global command and search sheet (the mobile `Ctrl/⌘+K`), quick-create menu, live activity drawer and the instance update banner.
- Result explorer: query autocomplete and syntax help, quick signal chips, a coverage strip, bulk delete, rescan, send to proxy and tripwire from a query, and next/previous stepping in detail sheets.
- Detail views for web assets (screenshot gallery, timeline, screenshot diffs, host structure), endpoints (tree and outline views, gone-since, verify), services, IP addresses, software CVEs and secrets.
- Scan detail: the full set of tabs (overview, exposures, correlation graph, cloud storage, notes), queue position, tags, rescan and report generation.
- Compare runs: swap baseline and current, an all-dimensions tab, step-through change detail, an in-app diff viewer and rescan of changed assets.
- Scans list: stats and trend header, latest-per-target toggle, query bar with saved views, cancel all, row and bulk actions, and focused rescans.
- Uploads (`expo-document-picker`) and the rest of the file helpers.

**Phase 2: targets, exposures and CVEs**
- Full target detail with nine tabs: overview, web assets, DNS, WHOIS, BGP, infostealers, emails and breaches, cloud storage and notes.
- Targets list: estate tray, signal strip and type tabs, filters and saved views, import and export, row actions, bulk bar, and organization and tag management.
- CVE list and detail screens.
- Exposures (bands, rules, dismissed) and AI judgement.
- What's new: day-range strip, rich filters, per-row and bulk actions, and the visual changes tab with a before/after comparator.
- Dashboard widgets: quick actions, first-run launcher, customization, estate, findings and exploitation widgets, composition and scanning widgets, and the bug bounty and corporate mode widgets.

**Phase 3: automation, reports and collaboration**
- Scan engines (list and editor), schedules, scan contexts and tripwires (4-step wizard and run history).
- Notes hub with a contextual composer.
- Reports: generation, PDF preview, templates, themes and branding.
- Issue trackers: file issues, trackers and routes.
- Global toolbox and arsenal (Nuclei checks, wordlists, threat intel).

**Phase 4: AI, integrations and administration**
- Ask: the estate analyst, plus per-finding Ask and Investigate tabs with streamed answers.
- Bounty Hub with watches, programs, updates and platform reports.
- Proxy connectors (Burp Suite) and remote control (Telegram).
- Profile security: change username and password, two-factor setup with backup codes, personal access keys and an in-app API reference.
- Instance settings: general, users, proxies, notification channels, external API keys and AI providers and usage.
- First-run onboarding wizard and project creation.

**Smaller sign-in and session gaps**
- Backup-code mode on the two-factor screen and a recovery screen for an unreachable server.
- Mode and capability aware screens (bug bounty vs corporate).
