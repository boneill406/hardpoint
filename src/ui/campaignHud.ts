import type { CampaignStatus } from '../sim/modes/CampaignMode';
import type { BannerState, WaveHudState } from './waveHud';

/**
 * The campaign's run line and banner, in the wave mode's shape: in a room,
 * "Room 2 / 9 · Wave 3 / 5"; between rooms, how many are held and what to do.
 */
export function campaignHudState(status: CampaignStatus): WaveHudState {
  const { phase, conquered, fights, wave, waves } = status;
  const fighting = phase === 'banner' || phase === 'fighting';
  const inRoom = fighting || phase === 'cleared' || phase === 'breather';
  return {
    wave: inRoom
      ? `Room ${conquered + 1} / ${fights} · Wave ${wave} / ${waves}`
      : `Rooms ${conquered} / ${fights}`,
    enemies: fighting ? String(status.enemiesLeft) : undefined,
    countdown: countdownOf(status),
    banner: bannerOf(status),
  };
}

function countdownOf(status: CampaignStatus): string | undefined {
  switch (status.phase) {
    case 'breather':
      return `Next wave in ${Math.max(1, Math.ceil(status.secondsLeft))}`;
    case 'exploring':
      return status.waiting ? 'Waiting for partner' : 'Drive into the next room';
    case 'cards':
      return 'Pick a card';
    default:
      return undefined;
  }
}

function bannerOf({ phase, wave, waves, waiting }: CampaignStatus): BannerState | undefined {
  switch (phase) {
    case 'banner':
      return { text: `WAVE ${wave} / ${waves}`, tone: 'info' };
    case 'cleared':
      return { text: 'WAVE CLEARED', tone: 'good' };
    case 'conquered':
      return { text: 'ROOM TAKEN', tone: 'good' };
    case 'victory':
      return { text: 'CAMPAIGN WON', tone: 'good' };
    case 'defeat':
      return { text: 'DESTROYED', tone: 'bad' };
    case 'exploring':
      return waiting ? { text: 'WAITING FOR PARTNER', tone: 'info' } : undefined;
    case 'fighting':
    case 'breather':
    case 'cards':
      return undefined;
  }
}
