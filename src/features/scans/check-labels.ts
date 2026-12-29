const HYGIENE: Record<string, string> = {
  no_https_redirect: 'Plaintext without redirect',
  cookie_no_secure: 'Cookie without Secure',
  cookie_no_httponly: 'Session cookie without HttpOnly',
  cacheable_session: 'Session cookie in a cacheable response',
  cors_credentials: 'CORS credentials with wildcard origin',
  no_frame_protection: 'No framing protection',
  csp_unsafe_inline: 'CSP allows inline scripts',
  csp_wildcard_script: 'CSP allows any script origin',
  internal_address: 'Internal address disclosed',
  no_hsts: 'No HSTS',
  hsts_short: 'HSTS under a year',
  no_csp: 'No Content-Security-Policy',
  csp_report_only: 'CSP report-only',
  no_nosniff: 'No nosniff',
  no_referrer_policy: 'No Referrer-Policy',
  cors_any_origin: 'CORS allows any origin',
  server_version: 'Server version disclosed',
  runtime_disclosed: 'Runtime disclosed',
};

const POSTURE: Record<string, string> = {
  spf_missing: 'No SPF record',
  spf_any_sender: 'SPF allows any sender',
  spf_multiple: 'More than one SPF record',
  spf_lookup_limit: 'SPF over the lookup limit',
  dmarc_missing: 'No DMARC record',
  dmarc_none: 'DMARC policy is none',
  dmarc_subdomains_open: 'DMARC leaves subdomains open',
  dkim_weak_key: 'DKIM key under 1024 bits',
  dnssec_broken: 'DNSSEC validation fails',
  spf_soft_all: 'SPF does not fail unknown senders',
  dmarc_partial: 'DMARC applies to a share of mail',
  dmarc_no_reporting: 'DMARC without reporting',
  dkim_none_probed: 'No DKIM selector answered',
  mta_sts_missing: 'No MTA-STS policy',
  mta_sts_not_enforced: 'MTA-STS not enforcing',
  tls_rpt_missing: 'No TLS reporting',
  dnssec_missing: 'Zone not signed',
  caa_missing: 'No CAA record',
};

export function hygieneLabel(key: string): string {
  return HYGIENE[key] ?? key.replace(/_/g, ' ');
}

export function postureLabel(key: string): string {
  return POSTURE[key] ?? key.replace(/_/g, ' ');
}

export function originTitle(kind: string): string {
  if (kind === 'origin_exposed') return 'Origin reachable outside the CDN';
  if (kind === 'default_vhost') return 'Address serving a different site';
  return kind.replace(/_/g, ' ');
}
