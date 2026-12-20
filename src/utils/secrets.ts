const BULLETS = '••••••••';

/** A secret for display before it is revealed: a short prefix to tell kinds apart, then bullets. */
export function maskSecret(value: string | null | undefined): string {
  if (!value) return '';
  // The server already masks values it lists; never reduce those further or show more of them.
  if (value.includes('\u2022')) return value;
  // Prefixes such as `AKIA` or `ghp_` identify the kind; keep them only when they leave most of the value hidden.
  const keep = value.length >= 16 ? 4 : 0;
  return `${value.slice(0, keep)}${BULLETS}`;
}

/** Context lines quote the secret; hide every occurrence until the value is revealed. */
export function scrubSecret(text: string | null | undefined, value: string | null | undefined): string {
  if (!text) return '';
  if (!value) return text;
  return text.split(value).join(BULLETS);
}
