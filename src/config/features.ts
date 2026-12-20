// Mirrors rengine3 frontend/src/lib/config/features.ts and shared/definitions/features.py.

export const FEATURES = [
  'scans',
  'scan_setup',
  'tripwires',
  'targets',
  'triage',
  'delete',
  'secrets',
  'reporting',
  'issues',
  'burp',
  'ai',
  'toolbox',
  'bounty_hub',
  'remote_control',
  'api_access',
] as const;
export type Feature = (typeof FEATURES)[number];

export const FEATURE_LABELS: Record<Feature, string> = {
  scans: 'Scanning',
  scan_setup: 'Scan setup',
  tripwires: 'Tripwire editing',
  targets: 'Target editing',
  triage: 'Triage',
  delete: 'Deletion',
  secrets: 'Secret values',
  reporting: 'Reporting',
  issues: 'Issue filing',
  burp: 'Burp Suite',
  ai: 'AI',
  toolbox: 'Toolbox',
  bounty_hub: 'Bounty Hub',
  remote_control: 'Remote control',
  api_access: 'API access',
};

export const FEATURES_GRANTED_BY = 'An administrator grants features.';

export function featureLabel(feature: Feature): string {
  return FEATURE_LABELS[feature] ?? feature;
}

/** The server's refusal sentence, as `app/api/features.py` writes it. */
export function notGranted(label: string): string {
  return `${label} is not granted to this account.`;
}

const REFUSAL_SUFFIX = notGranted('');

/** What the server answers when an account without the secrets grant asks for secret values. */
export const SECRETS_MASKED = 'Secret values are masked for this account.';

/** A 403 the feature gate wrote for the signed-in account. */
export function isFeatureRefusal(status: number, message: string): boolean {
  if (status !== 403) return false;
  if (message === SECRETS_MASKED) return true;
  return message.endsWith(REFUSAL_SUFFIX) && message.length > REFUSAL_SUFFIX.length;
}

export const PROJECT_NOT_FOUND = 'Project not found.';

export function isProjectLost(status: number, message: string): boolean {
  return status === 404 && message === PROJECT_NOT_FOUND;
}

interface FeatureHolder {
  effective_features?: readonly string[] | null;
}

/** The server computes `effective_features` from grants, role and instance mode. */
export function holdsFeature(user: FeatureHolder | null | undefined, feature: Feature): boolean {
  return !!user?.effective_features?.includes(feature);
}

export function refusalFor(user: FeatureHolder | null | undefined, feature: Feature): string | null {
  return holdsFeature(user, feature) ? null : notGranted(featureLabel(feature));
}

/** Reloads the account once per distinct refusal until `reset`. */
export function refusalReload(reload: () => Promise<unknown>) {
  const answered = new Set<string>();
  let pending: Promise<unknown> | null = null;
  return {
    refused(detail: string): Promise<unknown> | null {
      if (answered.has(detail)) return null;
      answered.add(detail);
      pending ??= reload().finally(() => {
        pending = null;
      });
      return pending;
    },
    reset() {
      answered.clear();
    },
  };
}
