import { describe, expect, it } from 'vitest';
import { coverLevel, mapCards, mapDetails } from '../../src/app/mapCards';
import { COOP_ARENA } from '../../src/sim/defs/arenas';
import { WAVE_MAP_NAMES, WAVE_MAPS } from '../../src/sim/defs/waveMaps';

describe('map cards (menus plan step 5)', () => {
  it('offers generated cover first, then every sketched room; co-op its own arena first', () => {
    const solo = mapCards(false);
    expect(solo.map((card) => card.id)).toEqual(['generated', ...WAVE_MAP_NAMES]);
    expect(solo[0]?.note).toBe('New cover each run');
    const coop = mapCards(true);
    expect(coop[0]?.name).toBe('Co-op arena');
    expect(coop[0]?.arena).toBe(COOP_ARENA);
  });

  it('says how covered a map is by how much floor is near cover, not by one big block', () => {
    expect(coverLevel(WAVE_MAPS['center-block'])).toBe('open');
    expect(coverLevel(WAVE_MAPS.courtyard)).toBe('some cover');
    expect(coverLevel(WAVE_MAPS.corridors)).toBe('dense');
  });

  it("gives the highlighted card's size, gates and cover in a line", () => {
    const courtyard = mapCards(false).find((card) => card.id === 'courtyard');
    expect(courtyard && mapDetails(courtyard)).toBe('40 × 34 · 8 gates · some cover');
  });
});
