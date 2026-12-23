import type { Angles, LimpPose } from './rig';

const DEG = Math.PI / 180;
/**
 * The resting poses were solved so that chest, hips and limbs all lie on the
 * floor; `SoldierFigure` then sets his height. Face down his chest lies flat:
 * bent back over an arm under him, it propped him up like a sphinx (fixed
 * 2026-12-18, with `limpArms` measuring from his trunk).
 */
export const deg = (pitch: number, yaw = 0, roll = 0): Angles => [
  pitch * DEG,
  yaw * DEG,
  roll * DEG,
];

/** On his back, arms flung out, one knee up. */
export const ON_HIS_BACK: LimpPose = {
  body: deg(-89, 0, 0),
  pelvis: deg(0, 8, 0),
  chest: deg(19, -12, 0),
  head: deg(-42, 38, 0),
  'thigh-left': deg(8, 0, -16),
  'shin-left': deg(10, 0, 0),
  'foot-left': deg(25, -25, 0),
  'thigh-right': deg(-30, 0, 24),
  'shin-right': deg(82, 0, 0),
  'foot-right': deg(20, 20, 0),
  'arm-left': deg(-35, -150, -5),
  'arm-right': deg(-30, 169, -10),
};
/** On his back, twisted at the waist, an arm across his chest. */
export const TWISTED: LimpPose = {
  body: deg(-89, 0, 10),
  pelvis: deg(0, 34, 0),
  chest: deg(28, -30, 0),
  head: deg(-46, -45, 0),
  'thigh-left': deg(-10, 0, -4),
  'shin-left': deg(65, 0, 0),
  'foot-left': deg(35, 0, 0),
  'thigh-right': deg(-22, 0, 12),
  'shin-right': deg(38, 0, 0),
  'foot-right': deg(43, 0, 0),
  'arm-left': deg(10, 83, 7),
  'arm-right': deg(-55, 149, 1),
};
/** On his face, one arm out ahead and one bent beside him, a leg drawn up. */
export const ON_HIS_FACE: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, -8, 0),
  chest: deg(0, 12, 0),
  head: deg(22, 62, 0),
  'thigh-left': deg(-19, 0, -30),
  'shin-left': deg(48, 0, 0),
  'foot-left': deg(15, 0, 0),
  'thigh-right': deg(-6, 0, 8),
  'shin-right': deg(4, 0, 0),
  'foot-right': deg(68, 0, 0),
  'arm-left': deg(-86, -75, -49),
  'arm-right': deg(45, 60, -19),
};
/** Curled up on his side. */
export const ON_HIS_SIDE: LimpPose = {
  body: deg(10, 0, 78),
  pelvis: deg(0, 12, 0),
  chest: deg(24, -14, 0),
  head: deg(40, -10, 14),
  'thigh-left': deg(-72, 0, 11),
  'shin-left': deg(88, 0, 0),
  'foot-left': deg(14, 0, 0),
  'thigh-right': deg(-38, 0, -9),
  'shin-right': deg(70, 0, 0),
  'foot-right': deg(24, 0, 0),
  'arm-left': deg(20, -3, 16),
  'arm-right': deg(-31, -50, -12),
};
/** Flat out, limbs anyhow. */
export const SPRAWLED: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, 14, 0),
  chest: deg(0, -16, 0),
  head: deg(26, -70, 0),
  'thigh-left': deg(4, 0, -34),
  'shin-left': deg(12, 0, 0),
  'foot-left': deg(27, -30, 0),
  'thigh-right': deg(-30, 0, 38),
  'shin-right': deg(58, 0, 0),
  'foot-right': deg(50, 30, 0),
  'arm-left': deg(-115, -56, 47),
  'arm-right': deg(-8, 51, 33),
};
/** On his back, a knee fallen out to the side, one arm up past his head. */
export const KNEE_OUT: LimpPose = {
  body: deg(-89, 0, 0),
  pelvis: deg(0, -8, 0),
  chest: deg(21, 12, 0),
  head: deg(-42, -38, 0),
  'thigh-left': deg(-32, -99, -12),
  'shin-left': deg(69, 0, 0),
  'foot-left': deg(22, -11, -4),
  'thigh-right': deg(0, 5, 24),
  'shin-right': deg(24, 0, 0),
  'foot-right': deg(31, 30, 0),
  'arm-left': deg(-166, -16, 41),
  'arm-right': deg(-20, 161, 19),
};
/** Flat on his face, one arm along his side. */
export const FACE_DOWN: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, 6, 0),
  chest: deg(0, -12, 0),
  head: deg(22, -62, 0),
  'thigh-left': deg(-3, 14, -15),
  'shin-left': deg(8, 0, 0),
  'foot-left': deg(54, 0, -1),
  'thigh-right': deg(-29, 19, 22),
  'shin-right': deg(16, 0, 0),
  'foot-right': deg(61, 20, 1),
  'arm-left': deg(66, -22, -8),
  'arm-right': deg(-111, 33, 7),
};
/** Rolled half onto his side, knees apart. */
export const HALF_ON_HIS_SIDE: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, 62, 0),
  chest: deg(-5, -19, 1),
  head: deg(42, -22, 6),
  'thigh-left': deg(-43, -2, 13),
  'shin-left': deg(32, 0, 0),
  'foot-left': deg(23, -12, -4),
  'thigh-right': deg(-35, -44, -8),
  'shin-right': deg(38, 0, 0),
  'foot-right': deg(43, -1, -1),
  'arm-left': deg(15, 11, 13),
  'arm-right': deg(-47, -20, 6),
};
/** On his knees, folded forward till his head is on the ground. */
export const BOWED: LimpPose = {
  body: deg(52, 0, 0),
  pelvis: deg(0, 4, 0),
  chest: deg(54, 7, 0),
  head: deg(14, 19, 3),
  'thigh-left': deg(-96, 1, -7),
  'shin-left': deg(142, 0, 0),
  'foot-left': deg(28, 0, 0),
  'thigh-right': deg(-91, -1, 8),
  'shin-right': deg(135, 0, 0),
  'foot-right': deg(37, -1, 0),
  'arm-left': deg(22, 8, -4),
  'arm-right': deg(-5, 9, -1),
};
/** Sitting against whatever stopped him, legs out, chin down. */
export const SLUMPED: LimpPose = {
  body: deg(-14, 0, 0),
  pelvis: deg(0, 4, 0),
  chest: deg(12, 8, 6),
  head: deg(42, 22, 8),
  'thigh-left': deg(-76, -3, -12),
  'shin-left': deg(4, 0, 0),
  'foot-left': deg(15, -21, -3),
  'thigh-right': deg(-100, 6, 18),
  'shin-right': deg(50, 0, 0),
  'foot-right': deg(11, 20, 1),
  'arm-left': deg(61, -20, 4),
  'arm-right': deg(50, 20, 21),
};
/** Turned over onto his back from lying on his front (so his hips turn, not his body). */
export const ROLLED_ON_HIS_BACK: LimpPose = {
  body: deg(89, 0, 0),
  pelvis: deg(0, 180, 0),
  chest: deg(21, 10, 0),
  head: deg(-42, 30, 0),
  'thigh-left': deg(4, -9, -17),
  'shin-left': deg(6, 0, 0),
  'foot-left': deg(25, -24, -1),
  'thigh-right': deg(-29, 87, 14),
  'shin-right': deg(58, 0, 0),
  'foot-right': deg(20, 5, 2),
  'arm-left': deg(8, 80, 4),
  'arm-right': deg(-30, 173, -6),
};
/** His knees have gone, his chin is on his chest. */
export const KNEELING: LimpPose = {
  body: deg(6),
  chest: deg(34, 6),
  head: deg(30),
  'arm-left': deg(55, -12),
  'arm-right': deg(48, 16),
  'thigh-left': deg(-14, 0, -6),
  'shin-left': deg(102),
  'foot-left': deg(50),
  'thigh-right': deg(2, 0, 8),
  'shin-right': deg(86),
  'foot-right': deg(50),
};
/** The moment it hits: head and arms whip after the body. */
export const STRUCK_IN_FRONT: LimpPose = {
  body: deg(-16),
  chest: deg(-24, 14),
  head: deg(26),
  'arm-left': deg(-50, -40),
  'arm-right': deg(-75, 45),
  'thigh-left': deg(-30, 0, -6),
  'shin-left': deg(38),
  'thigh-right': deg(14, 0, 6),
  'shin-right': deg(20),
};
export const STRUCK_FROM_BEHIND: LimpPose = {
  body: deg(14),
  chest: deg(-28, -8),
  head: deg(-34),
  'arm-left': deg(-40, -50),
  'arm-right': deg(-30, 60),
  'thigh-left': deg(-34),
  'shin-left': deg(50),
  'thigh-right': deg(12),
  'shin-right': deg(52),
};
/** In the air, folded round whatever threw him. */
export const FLYING: LimpPose = {
  body: deg(-58, 0, 14),
  chest: deg(28, 12),
  head: deg(24, 10),
  'arm-left': deg(-70, -55),
  'arm-right': deg(-95, 50),
  'thigh-left': deg(-62, 0, -18),
  'shin-left': deg(34),
  'thigh-right': deg(-30, 0, 20),
  'shin-right': deg(64),
};
/**
 * A burning man's arms, by step: one hand over his face, the other beating
 * up beside his head, elbows bent (straight arms swung like semaphore read as
 * odd, Brendan 2026-12-23). The two forearms' bends differ in axis: each is
 * the one that folds that hand toward his face.
 */
const burningArms = (side: 1 | -1): LimpPose => {
  const left = side === 1;
  return {
    'arm-left': left ? deg(-60, -10) : deg(-105, -35),
    'forearm-left': left ? deg(-85) : deg(-40),
    'arm-right': left ? deg(-105, 35) : deg(-60, 10),
    'forearm-right': left ? deg(0, -40) : deg(0, -85),
  };
};

/** Alight: hands at his face and beating, half doubled over. */
export const flailing = (side: 1 | -1): LimpPose => ({
  body: deg(6, 0, 7 * side),
  chest: deg(22, 14 * side),
  head: deg(-10, -12 * side),
  ...burningArms(side),
  'thigh-left': deg(side === 1 ? -30 : 6, 0, -5),
  'shin-left': deg(side === 1 ? 52 : 24),
  'thigh-right': deg(side === 1 ? 6 : -30, 0, 5),
  'shin-right': deg(side === 1 ? 24 : 52),
});

/** Alight and running from it, hands at his face and beating. */
export const runningAlight = (side: 1 | -1): LimpPose => ({
  ...flailing(side),
  body: deg(14, 0, 5 * side),
  'thigh-left': deg(side === 1 ? -58 : 26),
  'shin-left': deg(side === 1 ? 62 : 30),
  'foot-left': deg(side === 1 ? 0 : 25),
  'thigh-right': deg(side === 1 ? 26 : -58),
  'shin-right': deg(side === 1 ? 30 : 62),
  'foot-right': deg(side === 1 ? 25 : 0),
});
/** Hit in the belly: doubled over it, arms in. */
export const DOUBLED_OVER: LimpPose = {
  body: deg(8),
  chest: deg(58, 8),
  head: deg(24),
  'arm-left': deg(20, 34),
  'arm-right': deg(14, -30),
  'thigh-left': deg(-44, 0, -6),
  'shin-left': deg(58),
  'foot-left': deg(8),
  'thigh-right': deg(-26, 0, 8),
  'shin-right': deg(48),
  'foot-right': deg(8),
};
/** Reeling back a step, one foot behind him to catch himself. */
export const REELING: LimpPose = {
  body: deg(-12, 0, 5),
  chest: deg(-10, 22),
  head: deg(18, -10),
  'arm-left': deg(-64, -55),
  'arm-right': deg(-20, 50),
  'thigh-left': deg(-34, 0, -8),
  'shin-left': deg(22),
  'thigh-right': deg(34, 0, 8),
  'shin-right': deg(24),
};
/** Pitching forward a step, arms out to save himself. */
export const STUMBLING: LimpPose = {
  body: deg(24, 0, -4),
  chest: deg(14, -14),
  head: deg(-26),
  'arm-left': deg(-70, -20),
  'arm-right': deg(-50, 30),
  'thigh-left': deg(-56, 0, -5),
  'shin-left': deg(50),
  'thigh-right': deg(16, 0, 6),
  'shin-right': deg(46),
  'foot-right': deg(30),
};
