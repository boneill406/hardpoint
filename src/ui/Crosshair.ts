import type { ScreenXY } from './edgeArrow';
import {
  chargeBrightness,
  chargeColor,
  gaugeKey,
  heatColor,
  type CrosshairGauge,
  type GaugeSide,
} from './crosshairGauges';
import {
  CENTER_STROKE,
  DEFAULT_CROSSHAIR,
  shapeInnerEdge,
  type CrosshairStyle,
} from './crosshairStyle';
import { advanceFlash, flashStrength, markerSize, startFlash, type HitFlash } from './hitMarker';
import { centerParts, centerPlace, shapeParts, type ReticlePart } from './reticleGeometry';
import {
  SLASH_HALF,
  along,
  arcPath,
  dashSpans,
  heatGradient,
  pointAt,
  ringLayout,
  sideSpan,
  slashes,
  type RingLayout,
} from './ringGeometry';

const SVG_NS = 'http://www.w3.org/2000/svg';

const CSS = `
.crosshair { position: fixed; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
.crosshair[hidden] { display: none; }
.crosshair svg { position: absolute; left: 0; top: 0; overflow: visible; display: block; }
`;

/** Cream (the crosshair's color) as r, g, b. */
const CREAM = [242, 230, 184] as const;
const DARK = [20, 20, 20] as const;
const BLOCKED = [140, 140, 140] as const;
const ALERT = [235, 70, 50] as const;
/**
 * The HUD's colors (Brendan, P7c): ready / loaded (cream), armed (orange), and
 * one reloading color everywhere, the swarm pips' (P7d: #8a7a55).
 */
const HUD = {
  reloading: [138, 122, 85],
  ready: [232, 217, 160],
  armed: [255, 154, 60],
  energy: [255, 106, 90],
  locked: [122, 58, 52],
} as const;
/** Gauges are always fully visible (Brendan, P7b: no fading); the empty part of an arc is a faint track. */
const ALPHA = { bright: 0.95, track: 0.25, edge: 0.5 } as const;
/** How much wider (px) each stroke's dark edge is than the stroke. */
const EDGE = 2.2;
/** The barrel dot's radius (px) when the reticle has no center mark (P10). */
const BARREL_DOT = 1.5;
/** Overheat blinks per second. */
const BLINK_RATE = 4;

/** One side's SVG pieces. */
interface SideNodes {
  readonly edge: SVGPathElement;
  readonly track: SVGPathElement;
  readonly fill: SVGPathElement;
  readonly marker: SVGPathElement;
  readonly rounds: SVGGElement;
  /** The heat gradient fixed along the arc (P16), as `url(#…)`; none for the bottom. */
  readonly heat: string | undefined;
}

/** Numbers each crosshair's gradients, so their SVG ids never clash. */
let gradientIds = 0;

/**
 * The player's crosshair (M5-7; weapon gauges P7; customizable P8, Brendan):
 * a reticle where you are aiming (the mouse point, or the pad's aim point)
 * whose center mark moves to where the barrel points while the turret is
 * catching up, and snaps back once it is on target (P10). Two circles (P9): the reticle (a shape and a center mark,
 * `reticleGeometry`) inside the inner one; on the outer one, the weapon gauges by
 * trigger (`crosshairGauges`): heat and reload arcs left and right (magazine
 * rounds and the swarm's salvos in their place), the utility's rounds under
 * the ring between two slashes, all evenly spaced (`ringGeometry`). Every size
 * comes from a `CrosshairStyle`, changed live by the editor. SVG over the
 * canvas, read-only; colors by alpha, never CSS opacity (Safari stale paint).
 */
export class Crosshair {
  private readonly style: HTMLStyleElement;
  private readonly aim: HTMLDivElement;
  private readonly barrel: HTMLDivElement;
  private readonly aimSvg: SVGSVGElement;
  private readonly barrelSvg: SVGSVGElement;
  private layout: RingLayout;
  private sides: Record<GaugeSide, SideNodes>;
  private gauges: readonly CrosshairGauge[] = [];
  /** What each side last drew (`gaugeKey`), so an unchanged gauge costs nothing (M7-3b). */
  private readonly drawn = new Map<GaugeSide, string>();
  private flash: HitFlash | undefined;
  private hitMarker: SVGGElement = document.createElementNS(SVG_NS, 'g');
  private seconds = 0;

  constructor(parent: HTMLElement, look: CrosshairStyle = DEFAULT_CROSSHAIR) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.aim = document.createElement('div');
    this.aim.className = 'crosshair';
    this.aimSvg = document.createElementNS(SVG_NS, 'svg');
    this.aim.append(this.aimSvg);
    this.barrel = document.createElement('div');
    this.barrel.className = 'crosshair';
    this.barrelSvg = document.createElementNS(SVG_NS, 'svg');
    this.barrel.append(this.barrelSvg);
    parent.append(this.barrel, this.aim);
    this.layout = ringLayout(look);
    this.sides = this.build();
    this.update(undefined, undefined);
  }

  /** A new look (the editor): rebuilds the reticle at once. */
  setStyle(look: CrosshairStyle): void {
    this.layout = ringLayout(look);
    this.sides = this.build();
    this.setGauges(this.gauges, 0);
  }

  /** How far out (px) the reticle's inner circle reaches, to its stroke's outer edge: where the aim line stops (P11). */
  innerReach(): number {
    const { reticle } = this.layout.style;
    return reticle.radius + (reticle.shape === 'none' ? 0 : reticle.thickness / 2);
  }

  /** Once per frame: where the aim and the barrel are on screen (undefined hides each). */
  update(aim: ScreenXY | undefined, barrel: ScreenXY | undefined): void {
    place(this.aim, aim);
    // The center mark is the barrel marker (P10): it leaves the center while
    // the turret catches up and snaps back (`centerPlace`). With no center
    // mark, a small dot shows the barrel only while it is away.
    const spot = centerPlace(aim, barrel, this.layout.style);
    const hasMark = this.layout.style.reticle.center !== 'none';
    place(this.barrel, spot !== undefined && (hasMark || spot.away) ? spot.at : undefined);
  }

  /** Once per frame: the player's weapon gauges (`crosshairGauges`), `seconds` since last frame. */
  setGauges(gauges: readonly CrosshairGauge[], seconds: number): void {
    this.gauges = gauges;
    this.seconds += seconds;
    this.flash = advanceFlash(this.flash, seconds);
    this.drawHitMarker();
    for (const side of ['left', 'right', 'bottom'] as const) {
      const gauge = gauges.find((candidate) => candidate.side === side);
      const key = gaugeKey(gauge, this.blinkOn());
      if (this.drawn.get(side) !== key) {
        this.drawn.set(side, key);
        this.drawSide(this.sides[side], side, gauge);
      }
    }
  }

  /** One of your weapons' hits on an enemy (P13): flashes the hitmarker, red for a kill. */
  flashHit(kill: boolean): void {
    this.flash = startFlash(this.flash, kill);
  }

  dispose(): void {
    this.aim.remove();
    this.barrel.remove();
    this.style.remove();
  }

  /** Everything that only changes with the style: the ring, center and barrel marks, slashes, each side's nodes. */
  private build(): Record<GaugeSide, SideNodes> {
    const { style } = this.layout;
    const svg = this.aimSvg;
    svg.replaceChildren();
    this.drawn.clear();
    svg.append(...strokeParts(shapeParts(style.reticle), style.reticle.thickness));
    this.hitMarker = document.createElementNS(SVG_NS, 'g');
    svg.append(this.hitMarker);
    if (style.marks.slashes) {
      svg.append(...slashStrokes(this.layout));
    }
    const sides = {
      left: this.buildSide('left'),
      right: this.buildSide('right'),
      bottom: this.buildSide('bottom'),
    };
    const mark =
      style.reticle.center === 'none'
        ? strokeParts([{ kind: 'circle', radius: BARREL_DOT, filled: true }], CENTER_STROKE)
        : strokeParts(centerParts(style.reticle), CENTER_STROKE);
    this.barrelSvg.replaceChildren(...mark);
    return sides;
  }

  private buildSide(side: GaugeSide): SideNodes {
    const { distance, thickness } = this.layout.style.gauges;
    const span = sideSpan(this.layout, side);
    const whole = side === 'bottom' ? '' : arcPath(CENTER, distance, span[0], span[1]);
    const fade = this.layout.style.gauges.opacity;
    const edge = path(whole, rgba(DARK, ALPHA.edge * fade), thickness + EDGE);
    const track = path(whole, rgba(CREAM, ALPHA.track * fade), thickness);
    const fill = path('', rgba(HUD.ready, ALPHA.bright * fade), thickness);
    const marker = path('', 'none', 1.5);
    const rounds = document.createElementNS(SVG_NS, 'g');
    const heat = side === 'bottom' ? undefined : this.heatGradient(side, ALPHA.bright * fade);
    this.aimSvg.append(edge, track, fill, marker, rounds);
    return { edge, track, fill, marker, rounds, heat };
  }

  /** A side's heat gradient (`heatGradient`) in the SVG's defs; its `url(#…)` paint. */
  private heatGradient(side: 'left' | 'right', alpha: number): string {
    const { from, to, stops } = heatGradient(this.layout, side);
    const id = `crosshair-heat-${++gradientIds}`;
    const gradient = document.createElementNS(SVG_NS, 'linearGradient');
    gradient.setAttribute('id', id);
    gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
    gradient.setAttribute('x1', from.x.toFixed(2));
    gradient.setAttribute('y1', from.y.toFixed(2));
    gradient.setAttribute('x2', to.x.toFixed(2));
    gradient.setAttribute('y2', to.y.toFixed(2));
    for (const { offset, rgb } of stops) {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', offset.toFixed(4));
      stop.setAttribute('stop-color', rgba(rgb, 1));
      stop.setAttribute('stop-opacity', String(alpha));
      gradient.append(stop);
    }
    const defs = document.createElementNS(SVG_NS, 'defs');
    defs.append(gradient);
    this.aimSvg.append(defs);
    return `url(#${id})`;
  }

  private drawSide(nodes: SideNodes, side: GaugeSide, gauge: CrosshairGauge | undefined): void {
    const { distance } = this.layout.style.gauges;
    const span = sideSpan(this.layout, side);
    nodes.rounds.replaceChildren();
    nodes.marker.setAttribute('stroke', 'none');
    if (gauge === undefined || gauge.kind === 'rounds') {
      // No weapon, or one shown as rounds (in the arc's place): no arc on this side.
      nodes.edge.setAttribute('stroke', 'none');
      nodes.track.setAttribute('stroke', 'none');
      nodes.fill.setAttribute('d', '');
      if (gauge !== undefined) {
        drawRounds(nodes.rounds, this.layout, side, gauge);
      }
      return;
    }
    const fade = this.layout.style.gauges.opacity;
    nodes.edge.setAttribute('stroke', rgba(DARK, ALPHA.edge * fade));
    nodes.track.setAttribute('stroke', rgba(CREAM, ALPHA.track * fade));
    const end = along(span, gauge.fill);
    nodes.fill.setAttribute('d', gauge.fill > 0 ? arcPath(CENTER, distance, span[0], end) : '');
    nodes.fill.setAttribute('stroke', this.fillColor(gauge, nodes.heat));
    if (gauge.marker !== undefined) {
      const angle = along(span, gauge.marker);
      const inner = pointAt(CENTER, distance - 3, angle);
      const outer = pointAt(CENTER, distance + 3, angle);
      nodes.marker.setAttribute('d', line(inner, outer));
      // A locked reactor is empty, so its tick blinks rather than the fill (P19).
      const locked = gauge.tone === 'energy' && gauge.alert;
      const color = locked
        ? rgba(ALERT, this.blinkAlpha() * fade)
        : rgba(CREAM, ALPHA.bright * fade);
      nodes.marker.setAttribute('stroke', color);
    }
  }

  /** The hitmarker (P13): four diagonal ticks round the center, cream for a hit, red and larger for a kill. */
  private drawHitMarker(): void {
    const flash = this.flash;
    if (flash === undefined) {
      if (this.hitMarker.hasChildNodes()) {
        this.hitMarker.replaceChildren();
      }
      return;
    }
    const room = shapeInnerEdge(this.layout.style.reticle) - 1;
    const { inner, outer } = markerSize(flash, room);
    const strength = flashStrength(flash);
    const color = flash.kill ? ALERT : CREAM;
    const d = [45, 135, 225, 315]
      .map((angle) => line(pointAt(CENTER, inner, angle), pointAt(CENTER, outer, angle)))
      .join(' ');
    const width = flash.kill ? 2 : 1.6;
    this.hitMarker.replaceChildren(
      path(d, rgba(DARK, ALPHA.edge * strength), width + EDGE),
      path(d, rgba(color, strength), width),
    );
  }

  private fillColor(
    gauge: Extract<CrosshairGauge, { kind: 'arc' }>,
    heat: string | undefined,
  ): string {
    const fade = this.layout.style.gauges.opacity;
    const alpha = ALPHA.bright * fade;
    switch (gauge.tone) {
      case 'heat': {
        if (gauge.alert) {
          return rgba(ALERT, this.blinkAlpha() * fade);
        }
        // The HUD bar's gradient, fixed along the arc (P16).
        return heat ?? rgba(heatColor(gauge.fill), alpha);
      }
      case 'reload':
        // The HUD's colors: the reloading color while it fills, cream once ready (P7c).
        return rgba(gauge.ready ? HUD.ready : HUD.reloading, alpha);
      case 'blocked':
        return rgba(BLOCKED, alpha);
      case 'charge':
        return rgba(chargeColor(gauge.fill), alpha * chargeBrightness(gauge.fill));
      case 'energy':
        return rgba(gauge.alert ? HUD.locked : HUD.energy, alpha);
    }
  }

  /** The alert blink's opacity now (overheated, reactor locked). */
  private blinkAlpha(): number {
    return this.blinkOn() ? 1 : 0.35;
  }

  private blinkOn(): boolean {
    return Math.floor(this.seconds * BLINK_RATE * 2) % 2 === 0;
  }
}

/** The reticle's own origin: the SVG is placed with its (0, 0) on the aim point. */
const CENTER: ScreenXY = { x: 0, y: 0 };

/**
 * Rounds as dashes (P13, Brendan): the side's arc (or the bottom stretch) cut
 * into one dash per round (the swarm: per salvo), as wide as the arcs. A
 * loaded round is cream, orange while armed (about to fire), the reloading
 * color while its magazine is still reloading (P18); an empty one is the faint
 * track (P7c: empty while reloading, filled once loaded).
 */
function drawRounds(
  group: SVGGElement,
  layout: RingLayout,
  side: GaugeSide,
  gauge: Extract<CrosshairGauge, { kind: 'rounds' }>,
): void {
  const { distance, thickness, opacity: fade } = layout.style.gauges;
  const spans = dashSpans(layout, side, gauge.loaded.length);
  const paths = spans.map(([from, to]) => arcPath(CENTER, distance, from, to));
  const colorOf = (i: number): string => {
    if (gauge.loaded[i] !== true) {
      return rgba(CREAM, ALPHA.track * fade);
    }
    if (gauge.reloading) {
      // A magazine mid-reload (P18): rounds back in stay the reloading color until all are.
      return rgba(HUD.reloading, ALPHA.bright * fade);
    }
    return rgba(gauge.armed[i] === true ? HUD.armed : HUD.ready, ALPHA.bright * fade);
  };
  // Every dark edge under every dash, so neighbours never cut into each other.
  group.append(...paths.map((d) => path(d, rgba(DARK, ALPHA.edge * fade), thickness + EDGE)));
  group.append(...paths.map((d, i) => path(d, colorOf(i), thickness)));
}

/** The slashes (P10): short ticks across the outer circle between the side arcs and the utility's rounds. */
function slashStrokes(layout: RingLayout): SVGPathElement[] {
  const { angles, inner, outer } = slashes(layout);
  const fade = layout.style.gauges.opacity;
  return angles.flatMap((angle) => {
    const d = line(pointAt(CENTER, inner, angle), pointAt(CENTER, outer, angle));
    return [
      path(d, rgba(DARK, ALPHA.edge * fade), SLASH_HALF * 2 + EDGE),
      path(d, rgba(CREAM, ALPHA.bright * fade), SLASH_HALF * 2),
    ];
  });
}

/**
 * The reticle's parts (P9, `reticleGeometry`) as cream strokes over a dark
 * edge (all edges under all strokes, so the parts merge into one shape), `width` wide; filled parts (a dot, the chevron) filled cream.
 */
function strokeParts(parts: readonly ReticlePart[], width: number): SVGElement[] {
  // Every dark edge first, then every cream stroke (P11): drawn part by part,
  // one arm's edge would cut across the arm before it, so a cross showed its
  // layers instead of reading as one shape.
  const filled = (part: ReticlePart): boolean => 'filled' in part && part.filled;
  const edges = parts.map((part) =>
    path(
      partPath(part),
      rgba(DARK, ALPHA.edge),
      width + EDGE,
      filled(part) ? rgba(DARK, ALPHA.edge) : 'none',
    ),
  );
  const creams = parts.map((part) =>
    path(
      partPath(part),
      rgba(CREAM, ALPHA.bright),
      width,
      filled(part) ? rgba(CREAM, ALPHA.bright) : 'none',
    ),
  );
  return [...edges, ...creams];
}

function partPath(part: ReticlePart): string {
  switch (part.kind) {
    case 'line':
      return line(part.from, part.to);
    case 'arc':
      return arcPath(CENTER, part.radius, part.from, part.to);
    case 'circle': {
      // Two half arcs: an SVG arc can't start and end at the same point.
      const r = part.radius;
      return `M ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 Z`;
    }
    case 'polyline': {
      const [first, ...rest] = part.points;
      if (first === undefined) {
        return '';
      }
      const moves = rest.map((point) => `L ${point.x.toFixed(2)} ${point.y.toFixed(2)}`);
      return [`M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`, ...moves, part.closed ? 'Z' : '']
        .join(' ')
        .trim();
    }
  }
}

function line(from: ScreenXY, to: ScreenXY): string {
  return `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} L ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
}

function path(d: string, stroke: string, width: number, fill = 'none'): SVGPathElement {
  const element = document.createElementNS(SVG_NS, 'path');
  element.setAttribute('d', d);
  element.setAttribute('fill', fill);
  element.setAttribute('stroke', stroke);
  element.setAttribute('stroke-width', String(width));
  element.setAttribute('stroke-linecap', 'round');
  element.setAttribute('stroke-linejoin', 'round');
  return element;
}

function rgba(rgb: readonly number[], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/** Puts a zero-size container's origin (and so its SVG's 0, 0) on `at`. */
function place(element: HTMLDivElement, at: ScreenXY | undefined): void {
  element.hidden = at === undefined;
  if (at !== undefined) {
    element.style.transform = `translate(${at.x}px, ${at.y}px)`;
  }
}
