import { backoffDelay, channelsFor } from '@/live/events';
import { routeFor } from '@/notifications/local';
import { resolveProject } from '@/store/useProjectStore';
import { hasFeature } from '@/store/useSessionStore';
import { resolveScheme } from '@/theme/ThemeProvider';
import { severityOf } from '@/theme/tokens';
import type { Project, User } from '@/types/api';

const project = (id: string, is_active = true) => ({ id, name: id, slug: id, is_active }) as Project;

describe('resolveProject', () => {
  const projects = [project('a'), project('b'), project('old', false)];

  it('keeps a stored project that still exists', () => {
    expect(resolveProject(projects, 'b')?.id).toBe('b');
  });

  it('falls back to the first active project', () => {
    expect(resolveProject(projects, 'gone')?.id).toBe('a');
    expect(resolveProject(projects, 'old')?.id).toBe('a');
    expect(resolveProject(projects, undefined)?.id).toBe('a');
  });

  it('uses inactive projects only when nothing else exists', () => {
    expect(resolveProject([project('old', false)], undefined)?.id).toBe('old');
    expect(resolveProject([], 'x')).toBeNull();
  });
});

describe('resolveScheme', () => {
  it('honours an explicit choice', () => {
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });

  it('follows the system and defaults to dark', () => {
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', 'dark')).toBe('dark');
    expect(resolveScheme('system', null)).toBe('dark');
  });
});

describe('backoffDelay', () => {
  it('doubles from one second and caps at thirty', () => {
    const none = () => 0;
    expect(backoffDelay(0, none)).toBe(1_000);
    expect(backoffDelay(3, none)).toBe(8_000);
    expect(backoffDelay(10, none)).toBe(30_000);
    expect(backoffDelay(500, none)).toBe(30_000);
  });

  it('adds up to twenty percent jitter', () => {
    expect(backoffDelay(0, () => 1)).toBe(1_200);
  });

  it('subscribes to broadcast and the project channel', () => {
    expect(channelsFor('p1')).toEqual(['broadcast', 'project:p1']);
  });
});

describe('hasFeature', () => {
  const user = (over: Partial<User>) => ({ is_superuser: false, effective_features: [], ...over }) as User;

  it('trusts the server to fold the superuser role into effective features', () => {
    expect(hasFeature(user({ is_superuser: true, effective_features: ['secrets'] }), 'secrets')).toBe(true);
    // Mode-offered features stay off for superusers too, e.g. Bounty Hub in corporate mode.
    expect(hasFeature(user({ is_superuser: true, effective_features: ['secrets'] }), 'bounty_hub')).toBe(false);
  });

  it('reads effective features', () => {
    expect(hasFeature(user({ effective_features: ['triage'] }), 'triage')).toBe(true);
    expect(hasFeature(user({ effective_features: ['triage'] }), 'secrets')).toBe(false);
    expect(hasFeature(null, 'triage')).toBe(false);
  });
});

describe('routeFor', () => {
  it('prefers the scan, then the target, then the inbox', () => {
    expect(routeFor({ notification_metadata: { scan_id: 's', target_id: 't' } })).toBe('/scan/s');
    expect(routeFor({ notification_metadata: { target_id: 't' } })).toBe('/target/t');
    expect(routeFor({ notification_metadata: {} })).toBe('/notifications');
  });

  it('carries the notification project id so detail screens scope to the right project', () => {
    expect(
      routeFor({ project_id: 'p2', notification_metadata: { scan_id: 's1' } }),
    ).toBe('/scan/s1?projectId=p2');
    expect(
      routeFor({ project_id: 'p2', notification_metadata: { target_id: 't1' } }),
    ).toBe('/target/t1?projectId=p2');
    expect(
      routeFor({ project_id: 'p2', notification_metadata: {} }),
    ).toBe('/notifications?projectId=p2');
  });
});

describe('severityOf', () => {
  it('normalises unknown values to info', () => {
    expect(severityOf('CRITICAL')).toBe('critical');
    expect(severityOf('bogus')).toBe('info');
    expect(severityOf(null)).toBe('info');
  });
});
