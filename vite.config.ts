import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { coopRelay } from './tools/coopRelay';

/**
 * This build's id: its commit and when it was built (hosting plan step 5).
 * Co-op pages send it as they join, so the relay never seats two builds
 * together: their simulations would drift apart at once.
 */
function buildStamp(): { readonly id: string; readonly at: number } {
  const at = Date.now();
  let commit = 'unknown';
  try {
    commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    // Not a git checkout: the build time alone tells builds apart.
  }
  return { id: `${commit}-${at.toString(36)}`, at };
}

const build = buildStamp();

/** The game's version number, raised in `package.json` with each change (CLAUDE.md, Workflow). */
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

/** Writes `version.json` beside the built game: a page left open asks it whether a newer build is live. */
function versionFile(): Plugin {
  return {
    name: 'hardpoint-version-file',
    apply: 'build',
    generateBundle(): void {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(build) });
    },
  };
}

export default defineConfig({
  plugins: [coopRelay(), versionFile()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_BUILD_ID': JSON.stringify(build.id),
    'import.meta.env.VITE_BUILD_AT': JSON.stringify(String(build.at)),
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Babylon (~6.3 MB) + Rapier 2D with embedded WASM (~3.4 MB); ADR-0002 accepts a large bundle.
    // The limit sits just above today's size so unexpected growth still warns.
    chunkSizeWarningLimit: 10500,
  },
});
