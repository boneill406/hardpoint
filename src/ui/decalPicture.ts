import { DECAL_SHAPES } from '../render/views/tank/decalShapes';

const MARK = '#e9e6d6';
const CARD = '#1c1f1a';
/** The drawing's height, and how much of it the decal fills. */
const HEIGHT = 140;
const WIDTH = 240;
const SIZE = 112;

/** An image URL of a decal by itself, from the shapes the models wear; an empty ring for none. */
export function decalPicture(id: string): string {
  const pieces = DECAL_SHAPES[id];
  const drawn =
    pieces === undefined
      ? `<circle r="30" fill="none" stroke="${MARK}" stroke-width="6" opacity="0.6"/>` +
        `<path d="M-21 21L21-21" stroke="${MARK}" stroke-width="6" opacity="0.6"/>`
      : pieces
          .map(({ points, cut }) => {
            const at = points.map(([x, y]) => `${(x * SIZE).toFixed(1)},${(-y * SIZE).toFixed(1)}`);
            return `<polygon points="${at.join(' ')}" fill="${cut === true ? CARD : MARK}"/>`;
          })
          .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" ` +
    `viewBox="${-WIDTH / 2} ${-HEIGHT / 2} ${WIDTH} ${HEIGHT}">${drawn}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
