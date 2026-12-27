import type { EntityId } from '../sim/core/Entity';
import type { Vec2 } from '../sim/core/Vec2';
import type { Vehicle } from '../sim/vehicles/Vehicle';
import { amountLabel } from './amountLabel';
import { briefBarAlpha } from './briefBar';

/** Screen positions in CSS pixels (from `Renderer`), so this file needs no Babylon import. */
export interface OverlayProjector {
  /** Above a vehicle's drawn position (`height` u up; a default for tanks). */
  vehicle(id: EntityId, height?: number): { x: number; y: number } | undefined;
  /** A ground-plane point, `height` u up. */
  point(point: Vec2, height: number): { x: number; y: number } | undefined;
}

const BAR_WIDTH = 56;
/** A soldier's bar: short, no number, just over his head (u up). */
const SOLDIER_BAR = { width: 26, height: 2.3 };
/** How long a damage number floats (s), how far it rises (px), and how high above the hit it starts (u). */
const FLOAT = { seconds: 0.9, rise: 36, height: 1.0 };

interface Tag {
  readonly root: HTMLDivElement;
  readonly bar: HTMLDivElement;
  readonly fill: HTMLDivElement;
  readonly label: HTMLDivElement;
}

interface Floater {
  readonly element: HTMLDivElement;
  readonly point: Vec2;
  /** Sideways nudge (px) so a burst of MG hits doesn't stack into one number. */
  readonly drift: number;
  age: number;
}

/**
 * Health readout (`?hp=off` hides it; M3 plan D9): each hit's damage as a
 * number that floats up from where it hit and fades, and a thin health bar
 * over a vehicle for ~2 s after it is hit (P5: was always on while damaged;
 * `briefBarAlpha`). HTML over the canvas, read-only: it reads vehicle health
 * and `Hit` events and never writes simulation state.
 */
export class HealthOverlay {
  private readonly layer: HTMLDivElement;
  private readonly tags = new Map<EntityId, Tag>();
  private readonly floaters: Floater[] = [];
  /** Seconds since each vehicle was last hit, while its bar shows. */
  private readonly sinceHit = new Map<EntityId, number>();

  constructor(parent: HTMLElement) {
    this.layer = document.createElement('div');
    Object.assign(this.layer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      font: '12px/1.2 ui-monospace, Menlo, monospace',
      color: '#f2f2f2',
      // Hard, not blurred: the bars' labels move every frame (see `fadeFloater`).
      textShadow: '0 1px 0 #000',
    });
    parent.append(this.layer);
  }

  /** Called for each `Hit` event: starts a damage number at the impact point. */
  recordHit(point: Vec2, damage: number): void {
    const element = document.createElement('div');
    element.textContent = amountLabel(damage);
    Object.assign(element.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      font: 'bold 15px/1 ui-monospace, Menlo, monospace',
      whiteSpace: 'nowrap',
    });
    fadeFloater(element, 1);
    this.layer.append(element);
    // Render-side randomness only (never in the sim).
    this.floaters.push({ element, point, drift: (Math.random() - 0.5) * 20, age: 0 });
  }

  /** A vehicle was hit (any `Hit`, flames included): its bar shows, or stays up, from now. */
  noteHit(target: EntityId): void {
    this.sinceHit.set(target, 0);
  }

  /**
   * Once per frame, after rendering. `vehicles`: those that may show a bar
   * after a hit (enemies); `allies`: those whose bar always shows (Brendan,
   * 2026-12-26), soldiers' short and unnumbered.
   */
  update(
    vehicles: readonly Vehicle[],
    project: OverlayProjector,
    frameSeconds: number,
    allies: readonly Vehicle[] = [],
  ): void {
    for (const [id, seconds] of this.sinceHit) {
      this.sinceHit.set(id, seconds + frameSeconds);
    }
    this.updateBars(vehicles, project, allies);
    this.updateFloaters(project, frameSeconds);
  }

  dispose(): void {
    this.layer.remove();
  }

  /** A bar over each vehicle hit in the last ~2 s; tags for the rest are dropped. */
  private updateBars(
    vehicles: readonly Vehicle[],
    project: OverlayProjector,
    allies: readonly Vehicle[],
  ): void {
    const shown = new Set<EntityId>();
    for (const ally of allies) {
      const soldier = ally.infantry !== undefined;
      const point = project.vehicle(ally.id, soldier ? SOLDIER_BAR.height : undefined);
      if (point === undefined || ally.health.depleted) {
        continue;
      }
      shown.add(ally.id);
      const width = soldier ? SOLDIER_BAR.width : BAR_WIDTH;
      const { current, max } = ally.health;
      const tag = this.tagFor(ally.id, width);
      tag.root.style.transform = `translate(${point.x - width / 2}px, ${point.y}px)`;
      tag.fill.style.width = `${(current / max) * 100}%`;
      tag.label.textContent = soldier ? '' : `${amountLabel(current)}/${amountLabel(max)}`;
      fadeBar(tag, 1, current / max > 0.3);
    }
    for (const vehicle of vehicles) {
      const seconds = this.sinceHit.get(vehicle.id);
      const alpha = seconds === undefined ? 0 : briefBarAlpha(seconds);
      const point = alpha > 0 ? project.vehicle(vehicle.id) : undefined;
      if (point === undefined) {
        continue;
      }
      shown.add(vehicle.id);
      const { current, max } = vehicle.health;
      const tag = this.tagFor(vehicle.id);
      tag.root.style.transform = `translate(${point.x - BAR_WIDTH / 2}px, ${point.y}px)`;
      tag.fill.style.width = `${(current / max) * 100}%`;
      tag.label.textContent = `${amountLabel(current)}/${amountLabel(max)}`;
      fadeBar(tag, alpha, current / max > 0.3);
    }
    for (const [id, tag] of this.tags) {
      if (!shown.has(id)) {
        tag.root.remove();
        this.tags.delete(id);
      }
    }
    for (const [id, seconds] of this.sinceHit) {
      if (briefBarAlpha(seconds) === 0) {
        this.sinceHit.delete(id);
      }
    }
  }

  /** Each number rises and fades over its life, re-projected every frame so it stays on its spot as the camera moves. */
  private updateFloaters(project: OverlayProjector, frameSeconds: number): void {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const floater = this.floaters[i];
      if (floater === undefined) {
        continue;
      }
      floater.age += frameSeconds;
      const t = floater.age / FLOAT.seconds;
      const at = project.point(floater.point, FLOAT.height);
      if (t >= 1 || at === undefined) {
        floater.element.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      const rise = FLOAT.rise * (1 - (1 - t) * (1 - t));
      floater.element.style.transform = `translate(-50%, -50%) translate(${at.x + floater.drift}px, ${at.y - rise}px)`;
      fadeFloater(floater.element, t < 0.5 ? 1 : 1 - (t - 0.5) * 2);
    }
  }

  private tagFor(id: EntityId, width = BAR_WIDTH): Tag {
    const existing = this.tags.get(id);
    if (existing !== undefined) {
      return existing;
    }
    const root = document.createElement('div');
    Object.assign(root.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${width}px`,
    });
    const bar = document.createElement('div');
    Object.assign(bar.style, { height: '5px', background: '#000a', border: '1px solid #000' });
    const fill = document.createElement('div');
    Object.assign(fill.style, { height: '100%' });
    bar.append(fill);
    const label = document.createElement('div');
    Object.assign(label.style, { marginTop: '2px', whiteSpace: 'nowrap' });
    root.append(bar, label);
    this.layer.append(root);
    const tag = { root, bar, fill, label };
    this.tags.set(id, tag);
    return tag;
  }
}

/**
 * Fades a damage number by its colors' alpha, with a hard (unblurred)
 * outline. Not `opacity` and no blurred shadow: a moving element fading by
 * opacity gets its own compositing layer, and Safari leaves thin stale slivers
 * of it on screen (Brendan's "floating thin marks"; same family as M3-6, M4-5d).
 */
function fadeFloater(element: HTMLElement, alpha: number): void {
  const a = alpha.toFixed(3);
  element.style.color = `rgba(255, 227, 163, ${a})`;
  element.style.textShadow = `0 1px 0 rgba(0, 0, 0, ${a}), 1px 0 0 rgba(0, 0, 0, ${a}), -1px 0 0 rgba(0, 0, 0, ${a}), 0 -1px 0 rgba(0, 0, 0, ${a})`;
}

/** A bar faded by its colors' alpha (not `opacity`: it moves every frame; see `fadeFloater`). */
function fadeBar(tag: Tag, alpha: number, healthy: boolean): void {
  const a = alpha.toFixed(3);
  tag.bar.style.background = `rgba(0, 0, 0, ${(alpha * 0.67).toFixed(3)})`;
  tag.bar.style.borderColor = `rgba(0, 0, 0, ${a})`;
  tag.fill.style.background = healthy ? `rgba(111, 207, 91, ${a})` : `rgba(224, 83, 61, ${a})`;
  tag.label.style.color = `rgba(242, 242, 242, ${a})`;
  tag.label.style.textShadow = `0 1px 0 rgba(0, 0, 0, ${a})`;
}
