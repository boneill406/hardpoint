import type { AiDef } from '../ai/AiDef';
import type { Team } from '../ai/Squad';
import type { InfantryAiDef } from '../ai/InfantryAiDef';
import type { ScoutAiDef } from '../ai/ScoutAiDef';
import type { VehicleDef } from '../vehicles/VehicleDef';
import type { EncounterDef } from './EncounterDef';

/** One kind of enemy: what it drives and how it fights (M7-2b). */
export interface EnemyDef {
  readonly vehicle: VehicleDef;
  readonly ai: AiDef | ScoutAiDef | InfantryAiDef;
  readonly threat: ThreatDef;
  /** Soldiers who come with it: a squad, counted and scored as one enemy (infantry plan). */
  readonly followers?: readonly SoldierDef[];
  /** The team its first soldier is in (default: the base, which fires while the others go round). */
  readonly team?: Team;
}

/** One more soldier of a squad. */
export interface SoldierDef {
  readonly vehicle: VehicleDef;
  readonly ai: InfantryAiDef;
  readonly team?: Team;
}

/** What one enemy adds to a fight's difficulty (`fightScore`, P63), against the player's tank with its default weapons. */
export interface ThreatDef {
  /** How long it takes to beat once the player turns to it. */
  readonly secondsToBeat: number;
  /** Armor it costs the player each second until then, misses and time out of sight included. */
  readonly damagePerSecond: number;
}

/**
 * A batch of enemies that arrives together (M5 plan D2). Which gate is picked
 * by the simulation's `Rng` each run, preferring gates not used yet this wave,
 * so the player can't learn the order.
 */
export interface SpawnGroupDef {
  /** Seconds after the wave's banner ends. */
  readonly at: number;
  /** What comes out at once: one entry per vehicle. */
  readonly enemies: readonly EnemyDef[];
  /** `one-gate`: side by side at one gate (at most 2, its slots). `spread`: each from a different gate. */
  readonly from: 'one-gate' | 'spread';
  /** Use this gate instead of picking one (tutorial-style waves). Only with `one-gate`. */
  readonly gate?: string;
}

/** One version of a wave: its groups, in order of arrival. */
export type LineupDef = readonly SpawnGroupDef[];

export interface WaveDef {
  /**
   * The fights this wave can be (M7-2b): each run picks one with the
   * simulation's `Rng`, so runs differ and a seed still replays. Meant to be
   * about equally hard.
   */
  readonly lineups: readonly LineupDef[];
  /** Fraction of max armor repaired in the breather after this wave (GDD §4). */
  readonly repair: number;
}

/** Phase lengths in seconds; each must be a whole number of ticks. */
export interface WaveTimingDef {
  /** "WAVE n / 5" before the first group can arrive. */
  readonly banner: number;
  /** A group's gate glows this long before it emerges (M5-2). */
  readonly warning: number;
  /** "WAVE CLEARED" before the breather. */
  readonly cleared: number;
  /** Countdown between waves. */
  readonly breather: number;
}

/** Where tanks appear at a gate (u). */
export interface SpawnSlotsDef {
  /** How far inside the gate, so a tank (barrel included) clears the wall. */
  readonly inset: number;
  /** Center-to-center distance between a gate's two side-by-side slots. */
  readonly spacing: number;
  /** A gate is blocked while anything (a tank, the player included) is within this of a spot it needs. */
  readonly clearance: number;
  /** …or while a barricade or wreck is within this of one: more than half the longest hull's diagonal. */
  readonly barricadeClearance: number;
  /**
   * Enemies only come out of gates at least this far from the player (P65), so
   * nothing appears right behind it; unless every gate is nearer.
   */
  readonly playerDistance: number;
}

/** Everything a wave-survival run is made of (rule 8: content is data). */
export interface WaveSurvivalDef {
  readonly player: VehicleDef;
  readonly timing: WaveTimingDef;
  readonly slots: SpawnSlotsDef;
  readonly waves: readonly WaveDef[];
  /** Waves past the last one listed, generated harder each time, with checkpoints (endless waves). */
  readonly endless?: EndlessDef;
}

/**
 * Endless waves (Brendan, 2026-12-26): after the listed waves, each wave is a
 * generated fight (`generateFight`) scoring `growth` times the one before,
 * starting from the last listed wave's average. Every `checkpointEvery`
 * waves the run stops at a checkpoint: armor full, weapons fresh, a fallen
 * co-op partner back, and the players choose to keep going or end it as a
 * victory.
 */
export interface EndlessDef {
  /** What generated waves are made of; its limits on numbers grow with each wave (`endlessEncounter`). */
  readonly encounters: EncounterDef;
  /** Each generated wave's score over the one before. */
  readonly growth: number;
  /** A checkpoint after every this many waves (the listed ones count). */
  readonly checkpointEvery: number;
  /** Fraction of max armor repaired in the breather after a generated wave. */
  readonly repair: number;
}

/**
 * Computer allies (Brendan, 2026-12-26): "the level of allies scales up with
 * your wave # in multiples of 5 … not fixed, but random just like how the
 * waves are picked. there's a power limit per spawn and it could be divvied
 * up in different ways". Tier n is waves 5n − 4 to 5n; its limit is the
 * allies' total power, and each arrival (the start, then every checkpoint)
 * brings what the survivors leave of it, as a random mix (`drawAllies`).
 */
export interface AllyDef {
  /** What an ally may be, and the first tier it may come in (1: from the start). */
  readonly kinds: readonly { readonly unit: EnemyDef; readonly fromTier: number }[];
  /** The allies' power limit at tier 1, and how much more each tier after. */
  readonly power: { readonly first: number; readonly perTier: number };
  /** The most allied units out at once. */
  readonly mostUnits: number;
}
