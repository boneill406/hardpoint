import { describe, expect, it } from 'vitest';
import { blastRadius } from '../../src/app/blastRadius';
import { EMP_LAUNCHER, FLAME_PROJECTOR, MORTAR } from '../../src/sim/defs/weapons';

describe('blastRadius', () => {
  it("is the shell's blast, the pulse of an EMP, and where burning fuel splashes", () => {
    expect(blastRadius(MORTAR)).toBe(MORTAR.splash?.radius);
    expect(blastRadius(EMP_LAUNCHER)).toBe(EMP_LAUNCHER.emp?.radius);
    expect(blastRadius(FLAME_PROJECTOR)).toBe(FLAME_PROJECTOR.napalm?.douseRadius);
  });
});
