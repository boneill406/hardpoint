import { DurableObject } from 'cloudflare:workers';
import { take, type Window } from './relayRules';

/**
 * Counts what one address does (hosting plan step 3): one of these per
 * address, so limits hold however many rooms it tries. Counts live in memory:
 * forgotten if Cloudflare puts it away, which only happens once it is quiet.
 */
export class LimitObject extends DurableObject {
  private readonly windows = new Map<string, Window>();

  /** One more `kind` (rooms made, joins tried) within `limit` per `seconds`? */
  allow(kind: string, limit: number, seconds: number): boolean {
    const result = take(this.windows.get(kind), Date.now() / 1000, limit, seconds);
    this.windows.set(kind, result.window);
    return result.allowed;
  }
}
