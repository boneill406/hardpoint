import { PAD } from './bindings';

/**
 * A standard-mapping pad button's printed name ("RT", "X"), for tagging the
 * aim lines (P6b). Unknown buttons get their index.
 */
export function padButtonName(button: number): string {
  const entry = Object.entries(PAD.buttons).find(([, index]) => index === button);
  return entry === undefined ? `B${button}` : entry[0].toUpperCase();
}
