/** The viewer may not launch with this context or engine. Mirrors web `launchLocked`. */
export function launchLocked(
  row: { carries_credentials?: boolean; created_by?: string },
  user: { id: string; is_superuser: boolean } | null,
): boolean {
  return !!row.carries_credentials && !user?.is_superuser && row.created_by !== user?.id;
}

export function credentialLaunchRefusal(noun: string, name: string): string {
  return `${noun} ${name} carries credentials. Its creator or an administrator can launch with it.`;
}
