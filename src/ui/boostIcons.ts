/** Line drawings (24 × 24, stroked) for the boosts that aren't a unit you could take a picture of. */
const PATHS: Readonly<Record<string, string>> = {
  none: 'M12 7v10M7 12h10',
  'boost-coolant':
    'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  'boost-charges': 'M6 9h12v10H6zM9 9V5h6v4M12 11.5v5M9.5 14h5',
  'boost-armor': 'M12 3l7.5 2.5v6c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5v-6zM8.5 12l2.5 2.5 4.5-5',
  'boost-ally-armor':
    'M9 4l5.5 2v4.5c0 3.5-2.200 6-5.5 7.200-3.300-1.200-5.5-3.700-5.5-7.200V6zM16.5 7.5l4 1.300v3.700c0 3.300-1.800 5.800-5 7.300',
  'boost-reload': 'M19.5 12a7.5 7.5 0 1 1-2.200-5.300M19.5 3.5v4h-4M12 8v4l2.5 2',
  'boost-head-start': 'M4 5l7 7-7 7zM12 5l7 7-7 7zM21 5v14',
  'boost-stars':
    'M9.5 4l1.900 3.900 4.200.6-3 3 .7 4.200-3.800-2-3.800 2 .7-4.200-3-3 4.200-.6zM17.5 14v6M14.5 17h6',
};

/** An image URL of a boost's drawing; undefined for a boost with none (its unit's picture is shown). */
export function boostIcon(id: string): string | undefined {
  const path = PATHS[id];
  if (path === undefined) {
    return undefined;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140" viewBox="-8.571 0 41.143 24" fill="none" ` +
    `stroke="#f2e6b8" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
