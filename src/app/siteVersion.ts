import type { BuildStamp } from './coop/buildStamp';

/** Where a built site says which build it is serving (written by `vite.config.ts`). */
export const VERSION_FILE = 'version.json';

/** `fetch`, or a stand-in for tests. */
export type FetchVersion = (
  url: string,
  init: { readonly cache: 'no-store' },
) => Promise<{ readonly ok: boolean; json(): Promise<unknown> }>;

/**
 * Which build the site serves now, asked past the browser's cache: a page left
 * open keeps the build it loaded, so only the site can say if it is still the
 * latest. Undefined when it can't be told (offline, no such file).
 */
export async function askLiveBuild(fetchFn: FetchVersion): Promise<BuildStamp | undefined> {
  try {
    const answer = await fetchFn(VERSION_FILE, { cache: 'no-store' });
    const body = answer.ok ? await answer.json() : undefined;
    if (typeof body !== 'object' || body === null || !('id' in body) || !('at' in body)) {
      return undefined;
    }
    const { id, at } = body;
    return typeof id === 'string' && typeof at === 'number' ? { id, at } : undefined;
  } catch {
    return undefined;
  }
}

/** The game's version number, stamped in from `package.json` by `vite.config.ts`. */
export function appVersion(): string {
  const version: unknown = import.meta.env.VITE_APP_VERSION;
  return typeof version === 'string' ? version : 'dev';
}

/** The main menu's version line: the version number, this page's commit, when it was built, and whether the site has another build. */
export function versionLine(
  number: string,
  mine: BuildStamp,
  live: BuildStamp | undefined,
): string {
  const commit = mine.id.split('-')[0] ?? mine.id;
  const built = new Date(mine.at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const version = `Version ${number} (${commit}) · ${built}`;
  if (live === undefined) {
    return version;
  }
  if (live.id === mine.id) {
    return `${version} · latest`;
  }
  // An older build is live after a rollback: this page should reload then too.
  return live.at > mine.at
    ? `${version} · a newer version is out: reload`
    : `${version} · the site went back a version: reload`;
}
