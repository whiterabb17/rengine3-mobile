export type CommandKind =
  | 'start-scan'
  | 'add-target'
  | 'pause'
  | 'resume'
  | 'cancel'
  | 'cancel-all'
  | 'switch-theme'
  | 'switch-project'
  | 'navigate';

export interface ParsedCommand {
  kind: CommandKind;
  argument: string;
  path?: string;
}

const NAV: { match: RegExp; path: string }[] = [
  { match: /^(dashboard|home)$/i, path: '/' },
  { match: /^targets?$/i, path: '/targets' },
  { match: /^scans?$/i, path: '/scans' },
  { match: /^(surface|results)$/i, path: '/surface' },
  { match: /^(more|settings)$/i, path: '/more' },
  { match: /^notifications?$/i, path: '/notifications' },
  { match: /^(whats new|what's new)$/i, path: '/whats-new' },
  { match: /^exports?$/i, path: '/exports' },
  { match: /^about$/i, path: '/settings/about' },
];

/** Parse `>` command-mode text. Ask, engines and contexts stay out of Phase 1. */
export function parseCommand(raw: string): ParsedCommand | null {
  const text = raw.replace(/^>\s*/, '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/^(start scan|new scan|scan)$/.test(lower)) return { kind: 'start-scan', argument: '' };
  if (/^(add target|new target)$/.test(lower)) return { kind: 'add-target', argument: '' };
  if (/^pause(\s+scan)?$/.test(lower)) return { kind: 'pause', argument: '' };
  if (/^resume(\s+scan)?$/.test(lower)) return { kind: 'resume', argument: '' };
  if (/^cancel all/.test(lower)) return { kind: 'cancel-all', argument: '' };
  if (/^cancel(\s+scan)?$/.test(lower)) return { kind: 'cancel', argument: '' };
  if (/^(switch )?theme(\s+\w+)?$/.test(lower) || /^theme\s+/.test(lower)) {
    return { kind: 'switch-theme', argument: lower.replace(/^(switch )?theme\s*/, '') };
  }
  if (/^(switch )?project(\s+.+)?$/.test(lower) || /^project\s+/.test(lower)) {
    return { kind: 'switch-project', argument: text.replace(/^(switch\s+)?project\s*/i, '') };
  }
  const nav = NAV.find((n) => n.match.test(lower.replace(/^(go to|open|navigate)\s+/, '')));
  if (nav) return { kind: 'navigate', argument: text, path: nav.path };
  return null;
}

export const COMMAND_HELP = [
  'start scan',
  'add target',
  'pause',
  'resume',
  'cancel',
  'cancel all',
  'theme dark',
  'project <name>',
  'scans',
  'targets',
];
