import { describe, expect, it } from 'vitest';
import { askLiveBuild, versionLine, type FetchVersion } from '../../src/app/siteVersion';

const mine = { id: '9041268-my7na2fo', at: 1_000_000 };

const site =
  (body: unknown, ok = true): FetchVersion =>
  () =>
    Promise.resolve({ ok, json: () => Promise.resolve(body) });

describe('site version', () => {
  it('shows the version number and commit alone while the live build is unknown', () => {
    const line = versionLine('1.0.1', mine, undefined);
    expect(line).toMatch(/^Version 1\.0\.1 \(9041268\) · /);
    expect(line).not.toMatch(/latest|reload/);
  });

  it('says latest when the site serves this very build', () => {
    expect(versionLine('1.0.1', mine, { ...mine })).toMatch(/ · latest$/);
  });

  it('asks for a reload when the site has a newer build, even of the same commit', () => {
    expect(versionLine('1.0.1', mine, { id: '9041268-zzz', at: 2_000_000 })).toMatch(
      /a newer version is out: reload$/,
    );
  });

  it('asks for a reload after a rollback to an older build', () => {
    expect(versionLine('1.0.1', mine, { id: 'dc6cb1c-aaa', at: 5 })).toMatch(
      /went back a version: reload$/,
    );
  });

  it('reads the live build past the cache', async () => {
    const asked: unknown[] = [];
    const live = await askLiveBuild((url, init) => {
      asked.push([url, init]);
      return site(mine)(url, init);
    });
    expect(live).toEqual(mine);
    expect(asked).toEqual([['version.json', { cache: 'no-store' }]]);
  });

  it('knows nothing when the site is down, has no such file, or answers something else', async () => {
    expect(await askLiveBuild(() => Promise.reject(new Error('offline')))).toBeUndefined();
    expect(await askLiveBuild(site(mine, false))).toBeUndefined();
    expect(await askLiveBuild(site({ id: 3 }))).toBeUndefined();
    expect(await askLiveBuild(site(null))).toBeUndefined();
  });
});
