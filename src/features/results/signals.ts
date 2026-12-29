import type { Dimension } from '@/config/surface';

export interface SignalChip {
  label: string;
  token: string;
}

/** Quick signal chips the web result tables offer beside facets. */
export const DIMENSION_SIGNALS: Record<Dimension, SignalChip[]> = {
  web_assets: [
    { label: 'New', token: 'is:new' },
    { label: 'Has issues', token: 'is:issue' },
    { label: 'No WAF', token: 'waf:no' },
    { label: 'No CDN', token: 'cdn:no' },
    { label: 'Live', token: 'is:live' },
    { label: 'Screenshot', token: 'is:screenshot' },
  ],
  endpoints: [
    { label: 'New', token: 'is:new' },
    { label: 'Not verified', token: 'not is:probed' },
    { label: 'Static', token: 'is:static' },
    { label: 'Interesting', token: 'is:interesting' },
  ],
  services: [
    { label: 'New', token: 'is:new' },
    { label: 'Sensitive', token: 'is:sensitive' },
    { label: 'Non-web', token: 'not is:http' },
    { label: 'Named', token: 'is:named' },
    { label: 'No CDN', token: 'cdn:no' },
  ],
  ips: [
    { label: 'New', token: 'is:new' },
    { label: 'Sensitive', token: 'is:sensitive' },
    { label: 'Has web assets', token: 'is:hosted' },
    { label: 'No CDN', token: 'cdn:no' },
    { label: 'IPv6', token: 'is:v6' },
  ],
  vulnerabilities: [
    { label: 'New', token: 'is:new' },
    { label: 'Known exploited', token: 'is:kev' },
    { label: 'Has a CVE', token: 'is:cve' },
    { label: 'Cross-checked', token: 'is:cross-checked' },
    { label: 'Proven', token: 'is:proven' },
  ],
  software: [
    { label: 'New', token: 'is:new' },
    { label: 'Critical', token: 'severity:critical' },
    { label: 'High', token: 'severity:high' },
    { label: 'Medium', token: 'severity:medium' },
    { label: 'Low', token: 'severity:low' },
    { label: 'KEV', token: 'is:kev' },
    { label: 'Cross-checked', token: 'evidence:cross-checked' },
    { label: 'Firm', token: 'is:firm' },
    { label: 'Server stated', token: 'is:stated' },
    { label: 'Record range', token: 'range:record' },
    { label: 'NVD range', token: 'range:nvd' },
  ],
  secrets: [
    { label: 'Exposed', token: 'is:exposed' },
    { label: 'New', token: 'is:new' },
    { label: 'Cloud', token: 'group:cloud' },
    { label: 'Emails', token: 'secret:email' },
    { label: 'Shared', token: 'is:shared' },
  ],
};
