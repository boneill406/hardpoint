import type { FloorPlanDef } from '../arena/FloorDef';
import type { CampaignDef } from '../modes/CampaignMode';
import { CARDS, CARDS_OFFERED } from './cards';
import { ROOM_FLOOR } from './rooms';
import { PLAYER_TANK } from './vehicles';
import { ENDLESS_WAVES, SLICE_WAVES } from './waves';

// The campaign (`?mode=campaign`, docs/plans/campaign.md): a floor of big
// rooms, five waves each. Starting values for playing with.

export const CAMPAIGN_FLOOR: FloorPlanDef = {
  ...ROOM_FLOOR,
  // The start and nine rooms to take (plan D2).
  rooms: 10,
  grid: { cols: 4, rows: 4 },
  // Between the co-op arena (60 × 52) and rooms mode's (40 × 34).
  room: { width: 52, depth: 44 },
  gatesPerRoom: 6,
  // About as much cover for the floor as rooms mode's rooms have.
  cover: { ...ROOM_FLOOR.cover, pairs: [9, 15] },
  // Each room's first wave. The slice's first wave scores 8.8 and its fifth
  // 84; a room's waves grow 1.35 × each, so the nearest room's run from 9 to
  // 30 and the farthest's from 39 to 130, with allies and repairs between.
  difficulty: { first: 9, last: 39 },
};

export const CAMPAIGN: CampaignDef = {
  player: PLAYER_TANK,
  timing: { ...SLICE_WAVES.timing, conquered: 3 },
  slots: SLICE_WAVES.slots,
  encounters: ENDLESS_WAVES.encounters,
  wavesPerRoom: 5,
  waveGrowth: 1.35,
  repair: ENDLESS_WAVES.repair,
  enterDepth: 3.5,
  cards: CARDS,
  cardsOffered: CARDS_OFFERED,
};
