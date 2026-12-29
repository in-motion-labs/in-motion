import { DurableObject } from 'cloudflare:workers';
import { events } from './metrics.mjs';

// One compact aggregate per day and event plus lifetime totals. No event log.
export class Metrics extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS counts (day TEXT, event TEXT, actions INTEGER, browsers INTEGER, PRIMARY KEY(day,event))',
    );
  }
  record(batch) {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.cleaned) {
      this.sql.exec("DELETE FROM counts WHERE day <> 'all' AND day < date('now','-89 days')");
      this.cleaned = today;
    }
    for (const [name, mode] of batch) {
      this.sql.exec(
        `INSERT INTO counts (day,event,actions,browsers)
        VALUES (?, ?, 1, ?), ('all', ?, 1, ?)
        ON CONFLICT(day,event) DO UPDATE SET actions=counts.actions+1, browsers=counts.browsers+excluded.browsers`,
        today,
        name,
        Number(mode > 0),
        name,
        Number(mode === 2),
      );
    }
  }
  totals() {
    return this.sql
      .exec("SELECT * FROM counts WHERE day='all' OR day>=date('now','-89 days') ORDER BY day,event")
      .toArray();
  }
}

export async function handleMetrics(request, env) {
  const url = new URL(request.url);
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Robots-Tag': 'noindex',
  };
  const empty = (status) => new Response(null, { status, headers });
  if (!env.METRICS || url.search) return empty(404);
  try {
    const db = env.METRICS.getByName('in-motion');
    if (url.pathname === '/api/metrics' && request.method === 'GET') {
      if (!env.MOTION_METRICS_KEY) return empty(404);
      const utf8 = new TextEncoder();
      const key = utf8.encode('Bearer ' + env.MOTION_METRICS_KEY);
      const input = utf8.encode(request.headers.get('Authorization') || '');
      if (input.length !== key.length || !crypto.subtle.timingSafeEqual(input, key)) return empty(403);
      return Response.json({ asOf: new Date().toISOString(), counts: await db.totals() }, { headers });
    }
    if (url.pathname !== '/api/count' || request.method !== 'POST') return empty(405);
    if (request.headers.get('Origin') !== url.origin) return empty(403);
    const size = Number(request.headers.get('Content-Length'));
    if (!Number.isInteger(size) || size < 3 || size > 48) return empty(413);
    if (!request.headers.get('Content-Type')?.startsWith('text/plain')) return empty(415);
    const { success } = await env.COUNTS.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
    if (!success) return empty(429);
    const batch = (await request.text()).split(',').map((row) => row.split(':'));
    if (
      batch.length > 3 ||
      (batch.length === 3 &&
        (batch[0][0] !== 'import' || !batch[1][0].startsWith('csv_') || batch[2][0] !== 'tried')) ||
      new Set(batch.map((row) => row[0])).size !== batch.length ||
      batch.some((row) => row.length !== 2 || !events.includes(row[0]) || !/^[012]$/.test(row[1]))
    )
      return empty(400);
    await db.record(batch.map(([key, n]) => [key, Number(n)]));
    return empty(204);
  } catch {
    return empty(503);
  }
}
