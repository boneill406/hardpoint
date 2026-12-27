import { describe, expect, it } from 'vitest';
import type { CampaignStatus } from '../../src/sim/modes/CampaignMode';
import { campaignHudState } from '../../src/ui/campaignHud';
import { runHudState } from '../../src/ui/waveHud';

const status = (over: Partial<CampaignStatus>): CampaignStatus => ({
  kind: 'campaign',
  phase: 'exploring',
  wave: 1,
  waves: 5,
  conquered: 0,
  fights: 9,
  enemiesLeft: 0,
  secondsLeft: 0,
  waiting: false,
  offers: [],
  ...over,
});

describe('campaignHudState', () => {
  it('names the room and the wave while fighting in one', () => {
    const hud = campaignHudState(
      status({ phase: 'fighting', conquered: 2, wave: 3, enemiesLeft: 4 }),
    );
    expect(hud).toMatchObject({ wave: 'Room 3 / 9 · Wave 3 / 5', enemies: '4', banner: undefined });
  });

  it('counts rooms held and says what to do between rooms', () => {
    expect(campaignHudState(status({ conquered: 1 }))).toMatchObject({
      wave: 'Rooms 1 / 9',
      enemies: undefined,
      countdown: 'Drive into the next room',
    });
  });

  it('shows it is waiting for the partner before shutting a room', () => {
    expect(campaignHudState(status({ waiting: true }))).toMatchObject({
      countdown: 'Waiting for partner',
      banner: { text: 'WAITING FOR PARTNER', tone: 'info' },
    });
  });

  it('counts down the breather and banners each beat', () => {
    expect(campaignHudState(status({ phase: 'breather', secondsLeft: 3.2 })).countdown).toBe(
      'Next wave in 4',
    );
    expect(campaignHudState(status({ phase: 'banner', wave: 2 })).banner?.text).toBe('WAVE 2 / 5');
    expect(campaignHudState(status({ phase: 'conquered' })).banner?.text).toBe('ROOM TAKEN');
    expect(campaignHudState(status({ phase: 'victory' })).banner?.text).toBe('CAMPAIGN WON');
  });

  it('is what the HUD shows for a campaign status', () => {
    expect(runHudState(status({ conquered: 4 })).wave).toBe('Rooms 4 / 9');
  });
});
