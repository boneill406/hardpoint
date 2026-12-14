import type { ScreenXY } from './edgeArrow';
import { heatColor, type CrosshairGauge, type GaugeSide } from './crosshairGauges';
import { CENTER_STROKE, DEFAULT_CROSSHAIR, type CrosshairStyle } from './crosshairStyle';
import { centerParts, shapeParts, type ReticlePart } from './reticleGeometry';
import {
  PIP_OUTLINE,
  SLASH_HALF,
  along,
  arcPath,
  pipLayout,
  pointAt,
  ringLayout,
  sectorPath,
  segmentSpans,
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
} as const;
/** Gauges are always fully visible (Brendan, P7b: no fading); the empty part of an arc is a faint track. */
const ALPHA = { bright: 0.95, track: 0.25, edge: 0.5 } as const;
/** How much wider (px) each stroke's dark edge is than the stroke. */
const EDGE = 2.2;
/** Overheat blinks per second. */
const BLINK_RATE = 4;

/** One side's SVG pieces. */
interface SideNodes {
  readonly edge: SVGPathElement;
  readonly track: SVGPathElement;
  readonly fill: SVGPathElement;
  readonly marker: SVGPathElement;
  readonly rounds: SVGGElement;
}

/**
 * The player's crosshair (M5-7; weapon gauges P7; customizable P8, Brendan):
 * a reticle where you are aiming (the mouse point, or the pad's aim point)
 * and a small mark where the barrel points right now, so you see the turret
 * catching up. Two circles (P9): the reticle (a shape and a center mark,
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

  /** Once per frame: where the aim and the barrel are on screen (undefined hides each). */
  update(aim: ScreenXY | undefined, barrel: ScreenXY | undefined): void {
    place(this.aim, aim);
    place(this.barrel, barrel);
  }

  /** Once per frame: the player's weapon gauges (`crosshairGauges`), `seconds` since last frame. */
  setGauges(gauges: readonly CrosshairGauge[], seconds: number): void {
    this.gauges = gauges;
    this.seconds += seconds;
    for (const side of ['left', 'right', 'bottom'] as const) {
      const gauge = gauges.find((candidate) => candidate.side === side);
      this.drawSide(this.sides[side], side, gauge);
    }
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
    svg.append(
      ...strokeParts(shapeParts(style.reticle), style.reticle.thickness),
      ...strokeParts(centerParts(style.reticle), CENTER_STROKE),
    );
    if (style.marks.slashes) {
      svg.append(...slashStrokes(this.layout));
    }
    const sides = {
      left: this.buildSide('left'),
      right: this.buildSide('right'),
      bottom: this.buildSide('bottom'),
    };
    this.barrelSvg.replaceChildren(...barrelMark(style.marks.barrel, style.marks.barrelSize));
    return sides;
  }

  private buildSide(side: GaugeSide): SideNodes {
    const { distance, thickness } = this.layout.style.gauges;
    const span = sideSpan(this.layout, side);
    const whole = side === 'bottom' ? '' : arcPath(CENTER, distance, span[0], span[1]);
    const edge = path(whole, rgba(DARK, ALPHA.edge), thickness + EDGE);
    const track = path(whole, rgba(CREAM, ALPHA.track), thickness);
    const fill = path('', rgba(HUD.ready, ALPHA.bright), thickness);
    const marker = path('', 'none', 1.5);
    const rounds = document.createElementNS(SVG_NS, 'g');
    this.aimSvg.append(edge, track, fill, marker, rounds);
    return { edge, track, fill, marker, rounds };
  }

  private drawSide(nodes: SideNodes, side: GaugeSide, gauge: CrosshairGauge | undefined): void {
    const { distance } = this.layout.style.gauges;
    const span = sideSpan(this.layout, side);
    nodes.rounds.replaceChildren();
    nodes.marker.setAttribute('stroke', 'none');
    if (gauge === undefined || gauge.kind === 'pips') {
      // No weapon, or one shown as rounds (in the arc's place): no arc on this side.
      nodes.edge.setAttribute('stroke', 'none');
      nodes.track.setAttribute('stroke', 'none');
      nodes.fill.setAttribute('d', '');
      if (gauge !== undefined) {
        drawRounds(nodes.rounds, this.layout, side, gauge);
      }
      return;
    }
    nodes.edge.setAttribute('stroke', rgba(DARK, ALPHA.edge));
    nodes.track.setAttribute('stroke', rgba(CREAM, ALPHA.track));
    const end = along(span, gauge.fill);
    nodes.fill.setAttribute('d', gauge.fill > 0 ? arcPath(CENTER, distance, span[0], end) : '');
    nodes.fill.setAttribute('stroke', this.fillColor(gauge));
    if (gauge.marker !== undefined) {
      const angle = along(span, gauge.marker);
      const inner = pointAt(CENTER, distance - 3, angle);
      const outer = pointAt(CENTER, distance + 3, angle);
      nodes.marker.setAttribute('d', line(inner, outer));
      nodes.marker.setAttribute('stroke', rgba(CREAM, ALPHA.bright));
    }
  }

  private fillColor(gauge: Extract<CrosshairGauge, { kind: 'arc' }>): string {
    const alpha = ALPHA.bright;
    switch (gauge.tone) {
      case 'heat': {
        const blinkOn = Math.floor(this.seconds * BLINK_RATE * 2) % 2 === 0;
        if (gauge.alert) {
          return rgba(ALERT, blinkOn ? 1 : 0.35);
        }
        return rgba(heatColor(gauge.fill), alpha);
      }
      case 'reload':
        // The HUD's colors: the reloading color while it fills, cream once ready (P7c).
        return rgba(gauge.ready ? HUD.ready : HUD.reloading, alpha);
      case 'blocked':
        return rgba(BLOCKED, alpha);
      case 'placeholder':
        return rgba(CREAM, alpha);
    }
  }
}

/** The reticle's own origin: the SVG is placed with its (0, 0) on the aim point. */
const CENTER: ScreenXY = { x: 0, y: 0 };

/**
 * Rounds (Brendan): filled once loaded, an outline while not (P7c), orange
 * when armed (about to fire). Small plain circles, or (the swarm, P7d) the
 * side cut into one enclosed segment per salvo (P8: outlined like a circle).
 */
function drawRounds(
  group: SVGGElement,
  layout: RingLayout,
  side: GaugeSide,
  gauge: Extract<CrosshairGauge, { kind: 'pips' }>,
): void {
  const colorOf = (i: number): string =>
    rgba(gauge.armed[i] === true ? HUD.armed : HUD.ready, ALPHA.bright);
  const { pipVisible } = layout;
  if (gauge.shape === 'segment') {
    const { distance } = layout.style.gauges;
    const half = pipVisible - PIP_OUTLINE / 2;
    segmentSpans(layout, side, gauge.pips.length).forEach(([from, to], i) => {
      const d = sectorPath(CENTER, distance - half, distance + half, from, to);
      const color = colorOf(i);
      const loaded = gauge.pips[i] === true;
      group.append(
        path(d, rgba(DARK, ALPHA.edge), PIP_OUTLINE + EDGE),
        path(d, color, PIP_OUTLINE, loaded ? color : 'none'),
      );
    });
    return;
  }
  pipLayout(layout, side, gauge.pips.length).forEach((spot, i) => {
    const at = pointAt(CENTER, spot.radius, spot.angle);
    const color = colorOf(i);
    group.append(
      circle(at, spot.size + PIP_OUTLINE, rgba(DARK, ALPHA.edge)),
      circle(at, spot.size, gauge.pips[i] === true ? color : 'none', color, PIP_OUTLINE),
    );
  });
}

/** The slashes (Brendan, P7d): each side arc's bottom end continued outward as a short diagonal stroke. */
function slashStrokes(layout: RingLayout): SVGPathElement[] {
  const { angles, inner, outer } = slashes(layout);
  return angles.flatMap((angle) => {
    const d = line(pointAt(CENTER, inner, angle), pointAt(CENTER, outer, angle));
    return [
      path(d, rgba(DARK, ALPHA.edge), SLASH_HALF * 2 + EDGE),
      path(d, rgba(CREAM, ALPHA.bright), SLASH_HALF * 2),
    ];
  });
}

/**
 * The reticle's parts (P9, `reticleGeometry`) as cream strokes over a dark
 * edge, `width` wide; filled parts (a dot, the chevron) filled cream.
 */
function strokeParts(parts: readonly ReticlePart[], width: number): SVGElement[] {
  return parts.flatMap((part) => {
    const d = partPath(part);
    const fill = 'filled' in part && part.filled ? rgba(CREAM, ALPHA.bright) : 'none';
    const edgeFill = fill === 'none' ? 'none' : rgba(DARK, ALPHA.edge);
    return [
      path(d, rgba(DARK, ALPHA.edge), width + EDGE, edgeFill),
      path(d, rgba(CREAM, ALPHA.bright), width, fill),
    ];
  });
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

/** The barrel mark (P7d: a cross, always shown; P8: or a dot) of `size` px across. */
function barrelMark(kind: CrosshairStyle['marks']['barrel'], size: number): SVGElement[] {
  return kind === 'dot' ? dotPaths(size) : crossPaths(size);
}

function dotPaths(size: number): SVGCircleElement[] {
  return [
    circle(CENTER, size / 2 + PIP_OUTLINE, rgba(DARK, ALPHA.edge)),
    circle(CENTER, size / 2, rgba(CREAM, ALPHA.bright)),
  ];
}

function crossPaths(size: number): SVGPathElement[] {
  const half = size / 2;
  const d = `M ${-half} 0 H ${half} M 0 ${-half} V ${half}`;
  return [path(d, rgba(DARK, ALPHA.edge), 1.3 + EDGE), path(d, rgba(CREAM, ALPHA.bright), 1.3)];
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

function circle(
  at: ScreenXY,
  radius: number,
  fill: string,
  stroke = 'none',
  width = 0,
): SVGCircleElement {
  const element = document.createElementNS(SVG_NS, 'circle');
  element.setAttribute('cx', at.x.toFixed(2));
  element.setAttribute('cy', at.y.toFixed(2));
  element.setAttribute('r', String(radius));
  element.setAttribute('fill', fill);
  element.setAttribute('stroke', stroke);
  element.setAttribute('stroke-width', String(width));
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
