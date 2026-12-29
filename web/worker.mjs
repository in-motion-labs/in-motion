import { DurableObject } from 'cloudflare:workers';
import { handleMetrics } from './metrics-worker.mjs';
export { Metrics } from './metrics-worker.mjs';
import { lifetime, maxBytes } from './short.mjs';

// A single immutable record per link. A read checks expiry even if the alarm
// hasn't run yet. The storage input gate serializes concurrent writes.
export class Recap extends DurableObject {
  async create(body) {
    const store = this.ctx.storage;
    if (await store.get('entry')) return null;
    const expires = Date.now() + lifetime;
    await store.setAlarm(expires);
    await store.put('entry', { body, expires });
    return expires;
  }
  async read() {
    const entry = await this.ctx.storage.get('entry');
    return entry && entry.expires > Date.now() ? entry : null;
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

function reply(status, body = null, expires) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'Content-Type': 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Robots-Tag': 'noindex',
  };
  if (expires) headers['X-Recap-Expires'] = String(expires);
  return new Response(body, { status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/count' || url.pathname === '/api/metrics')
      return handleMetrics(request, env);
    const id = /^\/api\/recaps\/([A-Za-z0-9_-]{43})$/.exec(url.pathname)?.[1];
    if (!id || url.search) return reply(404);
    const writing = request.method === 'POST';
    if (!writing && request.method !== 'GET') return reply(405);
    const site = request.headers.get('Sec-Fetch-Site');
    if (site && site !== 'same-origin') return reply(403);
    if (writing) {
      if (request.headers.get('Origin') !== url.origin) return reply(403);
      if (request.headers.get('Content-Type') !== 'application/octet-stream') return reply(415);
      const length = Number(request.headers.get('Content-Length'));
      if (!Number.isSafeInteger(length) || length <= 28 || length > maxBytes) return reply(413);
    }
    try {
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      const limiter = writing ? env.CREATES : env.READS;
      if (!(await limiter.limit({ key: ip })).success) return reply(429);
      const obj = env.RECAPS.getByName(id);
      if (writing) {
        const body = await request.arrayBuffer();
        if (body.byteLength <= 28 || body.byteLength > maxBytes) return reply(413);
        const expires = await obj.create(body);
        return expires ? reply(201, null, expires) : reply(409);
      }
      const result = await obj.read();
      return result ? reply(200, result.body, result.expires) : reply(404);
    } catch {
      return reply(503);
    }
  },
};
