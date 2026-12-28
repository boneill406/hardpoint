import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_CREDITS } from '../../src/app/credits';

/** The art register's table rows: model, author, source, license. */
function registerRows(): string[][] {
  const text = readFileSync(new URL('../../art/LICENSES.md', import.meta.url), 'utf8');
  return text
    .split('\n')
    .filter((line) => line.startsWith('| "'))
    .map((line) =>
      line
        .split('|')
        .slice(1, 5)
        .map((cell) => cell.trim()),
    );
}

describe('credits (hosting plan step 5)', () => {
  it('credits every model in art/LICENSES.md, by name, author and source, and nothing else', () => {
    const rows = registerRows();
    expect(rows.length).toBeGreaterThan(0);
    const fromRegister = rows.map(([work, author, source]) => ({
      work: work?.replace(/"/g, ''),
      author,
      source,
    }));
    const shown = ART_CREDITS.map(({ work, author, source }) => ({ work, author, source }));
    expect(new Set(shown.map((credit) => JSON.stringify(credit)))).toEqual(
      new Set(fromRegister.map((credit) => JSON.stringify(credit))),
    );
  });

  it('names the license of every model as the register does', () => {
    for (const row of registerRows()) {
      expect(row[3]).toContain('CC BY 4.0');
    }
    for (const credit of ART_CREDITS) {
      expect(credit.license).toContain('CC BY 4.0');
      expect(credit.license).toContain('creativecommons.org/licenses/by/4.0');
    }
  });
});
