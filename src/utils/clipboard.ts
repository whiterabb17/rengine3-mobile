import * as Clipboard from 'expo-clipboard';

/** How long a copied secret stays on the clipboard. */
export const SENSITIVE_CLIPBOARD_MS = 60_000;

let pending: ReturnType<typeof setTimeout> | null = null;

/**
 * Copies text that should not linger: a secret value or a command carrying credentials. The
 * clipboard is emptied after a minute, but only if it still holds this text, so something the user
 * copied in the meantime is never wiped. The timer lives in the JS runtime, so a process killed
 * sooner leaves the text in place; it is a best-effort guard.
 */
export async function copySensitiveText(text: string, ttlMs = SENSITIVE_CLIPBOARD_MS): Promise<void> {
  await Clipboard.setStringAsync(text);
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    void (async () => {
      try {
        if ((await Clipboard.getStringAsync()) === text) await Clipboard.setStringAsync('');
      } catch {
        // The clipboard may be unreadable while backgrounded; nothing more can be done.
      }
    })();
  }, ttlMs);
}
