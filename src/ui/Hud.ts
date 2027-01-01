import type { Vehicle } from '../sim/vehicles/Vehicle';
import { amountLabel } from './amountLabel';
import { chargeBrightness, chargeColor } from './crosshairGauges';
import {
  hudState,
  type ChargeGauge,
  type HeatGauge,
  type ReloadGauge,
  type WeaponGauge,
} from './hudState';
import { runHudState, type RunStatus } from './waveHud';
import type { TeamRow } from './teamHud';
import { coversPoint } from './coversPoint';
import type { ScreenXY } from './edgeArrow';

/** Styles live with the component: the HUD is the only HTML in the game so far. */
const CSS = `
.hud { position: fixed; left: 16px; bottom: 16px; width: 240px; padding: 10px 12px;
  background: rgba(14, 16, 15, 0.72); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 4px;
  font: 11px/1.2 ui-monospace, Menlo, monospace; color: #e6e6dc; letter-spacing: 0.06em;
  pointer-events: none; user-select: none; transition: opacity 0.2s; }
.hud.hud-see-through { opacity: 0.25; }
.hud-row + .hud-row { margin-top: 8px; }
.hud-head { display: flex; justify-content: space-between; margin-bottom: 3px; text-transform: uppercase; }
.hud-value { opacity: 0.8; }
.hud-bar { position: relative; height: 8px; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
.hud-fill { height: 100%; width: 0; }
.hud-marker { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(255, 255, 255, 0.55); }
.hud-armor .hud-fill { background: #7fbf5f; }
/* Critical pulses the fill's color, not the row's opacity: an opacity animation puts the row on
   its own compositing layer, and Safari then leaves stale paint when the fill shrinks (M3-6 fix). */
.hud-armor.critical .hud-fill { background: #e0533d; animation: hud-critical 0.7s ease-in-out infinite alternate; }
@keyframes hud-critical { from { background-color: #e0533d; } to { background-color: #7a2a20; } }
/* One reloading color everywhere, the pips' (Brendan, P7d). */
.hud-reload .hud-fill { background: #8a7a55; }
.hud-pips { display: flex; gap: 4px; height: 8px; }
.hud-pip { position: relative; flex: 1; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
.hud-pip-fill { height: 100%; width: 0; background: #8a7a55; }
.hud-pip.loaded .hud-pip-fill { background: #e8d9a0; }
.hud-pip.armed .hud-pip-fill { background: #ff9a3c; }
.hud-reload.ready .hud-fill { background: #e8d9a0; }
.hud-heat .hud-fill { width: 100%;
  background: linear-gradient(90deg, #c2cc4b 0%, #e3d04a 25%, #e8913a 50%, #e0533d 75%, #e0533d 100%); }
.hud-energy .hud-fill { background: #ff6a5a; }
.hud-energy.locked .hud-fill { background: #7a3a34; }
.hud-energy.locked .hud-value { color: #ff6a50; animation: hud-pulse 0.35s ease-in-out infinite alternate; }
.hud-heat.overheated .hud-value { color: #ff6a50; animation: hud-pulse 0.35s ease-in-out infinite alternate; }
@keyframes hud-pulse { from { opacity: 1; } to { opacity: 0.45; } }
.hud-run { display: flex; justify-content: space-between; margin-bottom: 8px; padding-bottom: 7px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12); text-transform: uppercase; }
.hud-run[hidden] { display: none; }
.hud-wave { color: #f2e6b8; }
.hud-countdown { color: #9fd98a; }
/* Repair flash (M5-6a): a green glow on the bar and the amount gained, both fading out.
   Box-shadow and color, not opacity on the row (see the Safari note above). */
.hud-armor.repaired .hud-bar { animation: hud-repair 0.9s ease-out; }
@keyframes hud-repair { from { box-shadow: 0 0 0 2px #9fef7a, 0 0 10px #9fef7a; } to { box-shadow: none; } }
.hud-gain { margin-right: 8px; color: #9fef7a; }
.hud-armor.repaired .hud-gain { animation: hud-gain 1.6s ease-out forwards; }
/* Who fights beside you (co-op partner, allies): a compact line and a thin bar each. */
.hud-team { margin-top: 10px; padding-top: 7px; border-top: 1px solid rgba(255, 255, 255, 0.12); }
.hud-team[hidden] { display: none; }
.hud-team-title { text-transform: uppercase; opacity: 0.6; margin-bottom: 4px; }
.hud-mate + .hud-mate { margin-top: 5px; }
.hud-mate .hud-head { margin-bottom: 2px; }
.hud-mate .hud-bar { height: 4px; }
.hud-mate .hud-fill { background: #7fbf5f; }
.hud-mate.hurt .hud-fill { background: #e0a33d; }
.hud-mate.critical .hud-fill { background: #e0533d; }
.hud-mate.down { opacity: 0.45; }
@keyframes hud-gain { 0%, 60% { color: #9fef7a; } 100% { color: transparent; } }
`;

interface Row {
  readonly root: HTMLDivElement;
  readonly value: HTMLSpanElement;
  readonly fill: HTMLDivElement;
  readonly marker: HTMLDivElement;
  /** Per-round pips (the missile pod), each with its reload fill. */
  readonly pips: readonly { readonly root: HTMLDivElement; readonly fill: HTMLDivElement }[];
}

/**
 * The player's HUD (M3-6, M3 plan D10, GDD §7): armor, cannon reload and MG
 * heat bars. HTML over the canvas; reads the player's vehicle once per frame
 * and never writes simulation state. Since M5-6a a line on top shows the
 * wave, enemies left and the breather countdown, and the armor bar flashes
 * green on a repair.
 */

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly armor: Row;
  private readonly weapons: Row[] = [];
  private readonly run: { root: HTMLDivElement; wave: HTMLSpanElement; right: HTMLSpanElement };
  private readonly gain: HTMLSpanElement;
  private readonly team: HTMLDivElement;
  private mates: { readonly label: string; readonly row: Row }[] = [];

  constructor(parent: HTMLElement) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.run = this.addRunLine();
    this.armor = this.addRow('Armor', 'hud-armor');
    this.gain = document.createElement('span');
    this.gain.className = 'hud-gain';
    // Keep the armor number right-aligned: the gain sits just before it, in one right-hand group.
    const right = document.createElement('span');
    this.armor.value.replaceWith(right);
    right.append(this.gain, this.armor.value);
    this.team = document.createElement('div');
    this.team.className = 'hud-team';
    this.team.hidden = true;
    parent.append(this.root);
  }

  /**
   * Once per frame. The player's tank object stays readable after it is
   * destroyed (health 0). `run` is the mode's status; omitted in the
   * sandbox, which hides the wave line.
   */
  update(player: Vehicle, run?: RunStatus): void {
    this.showRun(run);
    const state = hudState(player);
    const { armor } = state;
    this.armor.fill.style.width = percent(armor.fraction);
    this.armor.value.textContent = `${amountLabel(armor.current)} / ${amountLabel(armor.max)}`;
    this.armor.root.classList.toggle('critical', armor.critical);

    state.weapons.forEach((gauge, index) => {
      const row = this.weapons[index] ?? this.addWeaponRow(gauge);
      this.showGauge(row, gauge);
    });
    // Last, below the weapon rows (which may be added later).
    this.root.append(this.team);
  }

  /** The team list (co-op partner, allies), once per frame; hidden when there is nobody. */
  showTeam(rows: readonly TeamRow[]): void {
    this.team.hidden = rows.length === 0;
    const same =
      rows.length === this.mates.length &&
      rows.every((row, index) => row.label === this.mates[index]?.label);
    if (!same) {
      this.team.replaceChildren();
      const title = document.createElement('div');
      title.className = 'hud-team-title';
      title.textContent = 'Team';
      this.team.append(title);
      this.mates = rows.map(({ label }) => {
        const row = this.addRow(label, 'hud-mate');
        this.team.append(row.root);
        return { label, row };
      });
    }
    rows.forEach((mate, index) => {
      const row = this.mates[index]?.row;
      if (row === undefined) return;
      row.fill.style.width = percent(mate.fraction);
      row.value.textContent = mate.value;
      row.root.classList.toggle('down', mate.down);
      row.root.classList.toggle('critical', !mate.down && mate.fraction <= 0.3);
      row.root.classList.toggle('hurt', mate.fraction > 0.3 && mate.fraction <= 0.6);
    });
  }

  /** The player's weapons changed (a debug refit, or a new run with another loadout): rebuild their rows. */
  resetWeapons(): void {
    for (const row of this.weapons) {
      row.root.remove();
    }
    this.weapons.length = 0;
  }

  /** Hidden on the title screen (M5-4). */
  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /**
   * Fades the panel nearly away while the player's tank is behind it (P6
   * follow-up, Brendan), so the HUD never hides your own tank. `tank` is its
   * screen point (CSS px), `reach` how far around it the tank is drawn.
   */
  revealTank(tank: ScreenXY | undefined, reach: number): void {
    const covered =
      tank !== undefined && coversPoint(this.root.getBoundingClientRect(), tank, reach);
    this.root.classList.toggle('hud-see-through', covered);
  }

  /** The breather repaired the player (`BreatherStarted`): flash the armor bar and show what was gained. */
  flashRepair(amount: number): void {
    if (amount <= 0) {
      return;
    }
    this.gain.textContent = `+${amountLabel(amount)}`;
    // Restart the animation even if the last flash is still running.
    this.armor.root.classList.remove('repaired');
    void this.armor.root.offsetWidth;
    this.armor.root.classList.add('repaired');
  }

  dispose(): void {
    this.root.remove();
    this.style.remove();
  }

  private showRun(run: RunStatus | undefined): void {
    this.run.root.hidden = run === undefined;
    if (run === undefined) {
      return;
    }
    const state = runHudState(run);
    this.run.wave.textContent = state.wave;
    this.run.right.textContent =
      state.countdown ?? (state.enemies === undefined ? '' : `Enemies ${state.enemies}`);
    this.run.right.className = state.countdown === undefined ? '' : 'hud-countdown';
  }

  private addRunLine(): { root: HTMLDivElement; wave: HTMLSpanElement; right: HTMLSpanElement } {
    const root = document.createElement('div');
    root.className = 'hud-run';
    const wave = document.createElement('span');
    wave.className = 'hud-wave';
    const right = document.createElement('span');
    root.append(wave, right);
    this.root.append(root);
    return { root, wave, right };
  }

  private addWeaponRow(gauge: WeaponGauge): Row {
    const label =
      gauge.kind === 'heat'
        ? `${gauge.name} heat`
        : gauge.kind === 'energy'
          ? `${gauge.name} · reactor`
          : gauge.name;
    const row = this.addRow(
      label,
      gauge.kind === 'heat' ? 'hud-heat' : gauge.kind === 'energy' ? 'hud-energy' : 'hud-reload',
      gauge.kind === 'charge' ? gauge.rounds.length : 0,
    );
    row.root.classList.add('hud-weapon');
    this.weapons.push(row);
    return row;
  }

  private showGauge(row: Row, gauge: WeaponGauge): void {
    if (gauge.kind === 'charge') {
      this.showPips(row, gauge);
      return;
    }
    if (gauge.kind === 'reload') {
      row.fill.style.width = percent(gauge.progress);
      row.value.textContent = reloadText(gauge);
      row.root.classList.toggle('ready', gauge.ready);
      // The railgun charging: its beam's blue, brighter as it fills (P20), blinking before it fires (P21); otherwise the row's CSS color.
      row.fill.style.backgroundColor =
        gauge.charging === true
          ? `rgba(${chargeColor(gauge.progress).join(', ')}, ${chargeBrightness(gauge.progress)})`
          : '';
      return;
    }
    if (gauge.kind === 'energy') {
      // The reactor: full bar = full pool; the marker is where a locked reactor frees up.
      row.fill.style.width = percent(gauge.energy);
      row.marker.style.display = 'block';
      row.marker.style.left = percent(gauge.rearmAt);
      row.value.textContent = gauge.locked
        ? 'Locked'
        : gauge.charging
          ? 'Charging'
          : `${Math.round(gauge.energy * 100)}%`;
      row.root.classList.toggle('locked', gauge.locked);
      return;
    }
    // The gradient spans the whole bar (green cold → red full); heat reveals it from the left.
    row.fill.style.clipPath = `inset(0 ${(100 - clamp01(gauge.heat) * 100).toFixed(1)}% 0 0)`;
    row.marker.style.display = 'block';
    row.marker.style.left = percent(gauge.rearmAt);
    row.value.textContent = heatText(gauge);
    row.root.classList.toggle('overheated', gauge.overheated);
  }

  /** The missile pod: each pip stays put and fills as its round reloads; the volley's rounds glow orange. */
  private showPips(row: Row, gauge: ChargeGauge): void {
    gauge.rounds.forEach((round, i) => {
      const pip = row.pips[i];
      if (pip === undefined) {
        return;
      }
      pip.fill.style.width = percent(round);
      pip.root.classList.toggle('loaded', !gauge.reloading && round >= 1 - 1e-6);
      pip.root.classList.toggle('armed', gauge.armed[i] === true);
    });
    if (gauge.reloading) {
      row.value.textContent = 'Reloading';
    } else if (gauge.phase === 'idle') {
      row.value.textContent = `${gauge.loaded} / ${gauge.rounds.length}`;
    } else {
      row.value.textContent = `Volley ${gauge.volley}`;
    }
  }

  private addRow(label: string, kind: string, pipCount = 0): Row {
    const root = document.createElement('div');
    root.className = `hud-row ${kind}`;
    const head = document.createElement('div');
    head.className = 'hud-head';
    const name = document.createElement('span');
    name.textContent = label;
    const value = document.createElement('span');
    value.className = 'hud-value';
    head.append(name, value);
    const bar = document.createElement('div');
    bar.className = 'hud-bar';
    const fill = document.createElement('div');
    fill.className = 'hud-fill';
    const marker = document.createElement('div');
    marker.className = 'hud-marker';
    marker.style.display = 'none';
    bar.append(fill, marker);
    const pips = Array.from({ length: pipCount }, () => {
      const pip = document.createElement('div');
      pip.className = 'hud-pip';
      const pipFill = document.createElement('div');
      pipFill.className = 'hud-pip-fill';
      pip.append(pipFill);
      return { root: pip, fill: pipFill };
    });
    if (pips.length > 0) {
      const strip = document.createElement('div');
      strip.className = 'hud-pips';
      strip.append(...pips.map((pip) => pip.root));
      root.append(head, strip);
    } else {
      root.append(head, bar);
    }
    this.root.append(root);
    return { root, value, fill, marker, pips };
  }
}

function clamp01(fraction: number): number {
  return Math.min(1, Math.max(0, fraction));
}

function percent(fraction: number): string {
  return `${(clamp01(fraction) * 100).toFixed(1)}%`;
}

/** "Overheated", or the heat; a chain gun adds its spin, so you see it wind up. */
function heatText(gauge: HeatGauge): string {
  if (gauge.overheated) {
    return 'Overheated';
  }
  const heat = `${Math.round(gauge.heat * 100)}%`;
  return gauge.spin === undefined ? heat : `Spin ${Math.round(gauge.spin * 100)}% · ${heat}`;
}

/** "Reloading", "Ready", "Charging" (the railgun), or for the mortar while moving, what to do about it. */
function reloadText(gauge: ReloadGauge): string {
  if (gauge.charging === true) {
    return 'Charging';
  }
  if (!gauge.ready) {
    return 'Reloading';
  }
  return gauge.planted ? 'Ready' : "Can't fire: moving";
}
