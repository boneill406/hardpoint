import { isCode, makeCode } from '../src/app/coop/roomCode';
import { RELAY_LIMITS } from './relayRules';
import type { LimitObject } from './LimitObject';
import type { RoomObject } from './RoomObject';

export { LimitObject } from './LimitObject';
export { RoomObject } from './RoomObject';

interface Env {
  readonly ASSETS: Fetcher;
  readonly ROOMS: DurableObjectNamespace<RoomObject>;
  readonly LIMITS: DurableObjectNamespace<LimitObject>;
}

/**
 * The hosted game (hosting plan step 3, ADR-0012): the built game as static
 * files, and the co-op relay under `/relay/`. `POST /relay/new` makes a room
 * and answers its code; a websocket to `/relay/<code>` joins it. Both only
 * from the game's own pages (the Origin header), and each within its
 * address's limits.
 */
const worker: ExportedHandler<Env> = {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/relay/')) {
      return env.ASSETS.fetch(request);
    }
    if (request.headers.get('Origin') !== url.origin) {
      return new Response('Forbidden', { status: 403 });
    }
    const address = request.headers.get('CF-Connecting-IP') ?? 'local';
    const limits = env.LIMITS.get(env.LIMITS.idFromName(address));
    if (url.pathname === '/relay/new') {
      return request.method === 'POST' ? newRoom(env, limits) : new Response(null, { status: 405 });
    }
    const code = url.pathname.slice('/relay/'.length);
    if (!isCode(code)) {
      return new Response('No such room', { status: 404 });
    }
    if (!(await limits.allow('join', RELAY_LIMITS.joinsPerMinute, 60))) {
      return new Response('Too many tries', { status: 429 });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export default worker;

async function newRoom(env: Env, limits: DurableObjectStub<LimitObject>): Promise<Response> {
  if (!(await limits.allow('room', RELAY_LIMITS.roomsPerHour, 60 * 60))) {
    return new Response('Too many rooms', { status: 429 });
  }
  // A taken code (vanishingly rare) is tried again with another.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeCode(crypto.getRandomValues(new Uint8Array(32)));
    if (code !== undefined && (await env.ROOMS.get(env.ROOMS.idFromName(code)).create())) {
      return Response.json({ code });
    }
  }
  return new Response('No room free', { status: 503 });
}
