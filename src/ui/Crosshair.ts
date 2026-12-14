import type { ScreenXY } from './edgeArrow';
import { heatColor, type CrosshairGauge, type GaugeSide } from './crosshairGauges';
import {
  RING,
  along,
  arcPath,
  pipLayout,
  pointAt,
  segmentSpans,
  sideSpan,
  slashes,
} from './ringGeometry';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The reticle's box (px): room for the ring, its pips and their dark edges. */
const SIZE = 44;
/** The barrel cross's box (px). */
const BARREL_SIZE = 9;
const CENTER: ScreenXY = { x: SIZE / 2, y: SIZE / 2 };

const CSS = `
.crosshair { position: fixed; left: 0; top: 0; pointer-events: none; }
.crosshair[hidden] { display: none; }
.crosshair-aim { width: ${SIZE}px; height: ${SIZE}px; }
.crosshair-barrel { width: ${BARREL_SIZE}px; height: ${BARREL_SIZE}px; }
`;

/** Cream (the crosshair's color) as r, g, b. */
const CREAM = [242, 230, 184] as const;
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
/** Overheat blinks per second. */
const BLINK_RATE = 4;

/** One side's SVG pieces. */
interface SideNodes {
  readonly edge: SVGPathElement;
  readonly track: SVGPathElement;
  readonly fill: SVGPathElement;
  readonly marker: SVGLineElement;
  readonly pips: SVGGElement;
}

/**
 * The player's crosshair (M5-7; split ring with weapon gauges, P7, Brendan): a
 * reticle where you are aiming (the mouse point, or the pad's aim point) and a
 * small cross where the barrel points right now, so you see the turret
 * catching up (P7d: a cross, always shown). The reticle is a ring split into
 * left and right arcs, and those arcs are the gauges of the weapons on those
 * triggers (`crosshairGauges`): heat and reload fill them, magazines are
 * small circles just outside them, the swarm's salvos the arc cut into
 * segments, deployables small circles under the ring between two slashes
 * that continue the arcs' bottom ends, all evenly spaced (`ringGeometry`).
 * SVG over the canvas, read-only; colors by alpha, never CSS opacity (Safari
 * stale paint).
 */
export class Crosshair {
  private readonly style: HTMLStyleElement;
  private readonly aim: HTMLDivElement;
  private readonly barrel: HTMLDivElement;
  private readonly sides: Record<GaugeSide, SideNodes>;
  private seconds = 0;

  constructor(parent: HTMLElement) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);
    this.aim = document.createElement('div');
    this.aim.className = 'crosshair crosshair-aim';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
    svg.setAttribute('width', String(SIZE));
    svg.setAttribute('height', String(SIZE));
    svg.style.display = 'block';
    svg.style.overflow = 'visible';
    this.sides = {
      left: this.buildSide(svg, 'left'),
      right: this.buildSide(svg, 'right'),
      bottom: this.buildSide(svg, 'bottom'),
    };
    svg.append(...slashStrokes());
    this.aim.append(svg);
    this.barrel = document.createElement('div');
    this.barrel.className = 'crosshair crosshair-barrel';
    this.barrel.append(barrelCross());
    parent.append(this.barrel, this.aim);
    this.setGauges([], 0);
    this.update(undefined, undefined);
  }

  /** Once per frame: where the aim and the barrel are on screen (undefined hides each). */
  update(aim: ScreenXY | undefined, barrel: ScreenXY | undefined): void {
    place(this.aim, aim);
    place(this.barrel, barrel);
  }

  /** Once per frame: the player's weapon gauges (`crosshairGauges`), `seconds` since last frame. */
  setGauges(gauges: readonly CrosshairGauge[], seconds: number): void {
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

  private buildSide(svg: SVGSVGElement, side: GaugeSide): SideNodes {
    const span = sideSpan(side);
    const whole = side === 'bottom' ? '' : arcPath(CENTER, RING.radius, span[0], span[1]);
    const edge = path(whole, rgba([20, 20, 20], ALPHA.edge), 4.5);
    const track = path(whole, rgba(CREAM, ALPHA.track), 2.2);
    const fill = path('', rgba(HUD.ready, ALPHA.bright), 2.2);
    const marker = document.createElementNS(SVG_NS, 'line');
    marker.setAttribute('stroke-width', '1.5');
    marker.setAttribute('stroke-linecap', 'round');
    const pips = document.createElementNS(SVG_NS, 'g');
    svg.append(edge, track, fill, marker, pips);
    return { edge, track, fill, marker, pips };
  }

  private drawSide(nodes: SideNodes, side: GaugeSide, gauge: CrosshairGauge | undefined): void {
    const span = sideSpan(side);
    nodes.pips.replaceChildren();
    nodes.marker.setAttribute('stroke', 'none');
    const segmented = gauge?.kind === 'pips' && gauge.shape === 'segment';
    // Segments replace the side's arc; otherwise the arc and its dark edge stay.
    nodes.edge.setAttribute('stroke', segmented ? 'none' : rgba([20, 20, 20], ALPHA.edge));
    if (gauge === undefined || gauge.kind === 'pips') {
      // No weapon on this trigger, or one shown as pips (outside the ring): the side arc is plain crosshair.
      const plain = side === 'bottom' || segmented ? 0 : ALPHA.bright;
      nodes.track.setAttribute('stroke', rgba(CREAM, plain));
      nodes.fill.setAttribute('d', '');
      if (gauge !== undefined) {
        drawPips(nodes.pips, side, gauge.pips, gauge.armed, gauge.shape);
      }
      return;
    }
    nodes.track.setAttribute('stroke', rgba(CREAM, ALPHA.track));
    const end = along(span, gauge.fill);
    nodes.fill.setAttribute('d', gauge.fill > 0 ? arcPath(CENTER, RING.radius, span[0], end) : '');
    nodes.fill.setAttribute('stroke', this.fillColor(gauge));
    if (gauge.marker !== undefined) {
      const angle = along(span, gauge.marker);
      const inner = pointAt(CENTER, RING.radius - 3, angle);
      const outer = pointAt(CENTER, RING.radius + 3, angle);
      nodes.marker.setAttribute('x1', String(inner.x));
      nodes.marker.setAttribute('y1', String(inner.y));
      nodes.marker.setAttribute('x2', String(outer.x));
      nodes.marker.setAttribute('y2', String(outer.y));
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
        // The HUD's colors: the reloading color while it fills, cream once ready (no white flash, P7c).
        return rgba(gauge.ready ? HUD.ready : HUD.reloading, alpha);
      case 'blocked':
        return rgba(BLOCKED, ALPHA.bright);
      case 'placeholder':
        return rgba(CREAM, alpha);
    }
  }
}

/**
 * Rounds (Brendan): filled once loaded, an outline while not (P7c: no clock
 * fill), orange when armed (about to fire). Small plain circles, or (the
 * swarm, P7d) the side's arc cut into one segment per salvo, empty ones a
 * faint track.
 */
function drawPips(
  group: SVGGElement,
  side: GaugeSide,
  pips: readonly boolean[],
  armed: readonly boolean[],
  shape: 'circle' | 'segment',
): void {
  const colorOf = (i: number): string =>
    armed[i] === true ? rgba(HUD.armed, ALPHA.bright) : rgba(HUD.ready, ALPHA.bright);
  if (shape === 'segment') {
    segmentSpans(side, pips.length).forEach(([from, to], i) => {
      const d = arcPath(CENTER, RING.radius, from, to);
      const color = pips[i] === true ? colorOf(i) : rgba(CREAM, ALPHA.track);
      group.append(
        path(d, rgba([20, 20, 20], ALPHA.edge), 4.5, 'none', 'butt'),
        path(d, color, 2.2, 'none', 'butt'),
      );
    });
    return;
  }
  pipLayout(side, pips.length).forEach((spot, i) => {
    const at = pointAt(CENTER, spot.radius, spot.angle);
    const color = colorOf(i);
    const edge = circle(at, RING.pipRadius + RING.pipStroke, rgba([20, 20, 20], ALPHA.edge));
    const body = circle(at, RING.pipRadius, pips[i] === true ? color : 'none');
    body.setAttribute('stroke', color);
    body.setAttribute('stroke-width', String(RING.pipStroke));
    group.append(edge, body);
  });
}

function path(
  d: string,
  stroke: string,
  width: number,
  fill = 'none',
  cap: 'round' | 'butt' = 'round',
): SVGPathElement {
  const element = document.createElementNS(SVG_NS, 'path');
  element.setAttribute('d', d);
  element.setAttribute('fill', fill);
  element.setAttribute('stroke', stroke);
  element.setAttribute('stroke-width', String(width));
  element.setAttribute('stroke-linecap', cap);
  return element;
}

function circle(at: ScreenXY, radius: number, fill: string): SVGCircleElement {
  const element = document.createElementNS(SVG_NS, 'circle');
  element.setAttribute('cx', at.x.toFixed(2));
  element.setAttribute('cy', at.y.toFixed(2));
  element.setAttribute('r', String(radius));
  element.setAttribute('fill', fill);
  return element;
}

/** The slashes (Brendan, P7d): each arc's bottom end continued outward as a short diagonal stroke, fencing off the utility pips. */
function slashStrokes(): SVGPathElement[] {
  const { angles, inner, outer } = slashes();
  return angles.flatMap((angle) => {
    const from = pointAt(CENTER, inner, angle);
    const to = pointAt(CENTER, outer, angle);
    const d = `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} L ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
    const width = RING.slash.halfWidth * 2;
    return [
      path(d, rgba([20, 20, 20], ALPHA.edge), width + 1.8),
      path(d, rgba(CREAM, ALPHA.bright), width),
    ];
  });
}

/** The barrel marker (P7d: a small cross, always shown), centered in its box. */
function barrelCross(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${BARREL_SIZE} ${BARREL_SIZE}`);
  svg.setAttribute('width', String(BARREL_SIZE));
  svg.setAttribute('height', String(BARREL_SIZE));
  svg.style.display = 'block';
  svg.style.overflow = 'visible';
  const middle = BARREL_SIZE / 2;
  const half = BARREL_SIZE / 2 - 1;
  const d = `M ${middle - half} ${middle} H ${middle + half} M ${middle} ${middle - half} V ${middle + half}`;
  svg.append(path(d, rgba([20, 20, 20], ALPHA.edge), 3), path(d, rgba(CREAM, ALPHA.bright), 1.3));
  return svg;
}

function rgba(rgb: readonly [number, number, number] | readonly number[], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function place(element: HTMLDivElement, at: ScreenXY | undefined): void {
  element.hidden = at === undefined;
  if (at !== undefined) {
    element.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
  }
}
