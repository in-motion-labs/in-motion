// Only the browser has the random key. The server gets its lookup digest and
// the encrypted full-link fragment, never a redirect URL or the original CSV.
export const lifetime = 30 * 86400000;
export const maxBytes = 14000 + 12 + 16;
const prefix = '#s.';
const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

async function material(bytes) {
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return { key, path: '/api/recaps/' + base64url(digest) };
}

async function request(path, options) {
  const response = await fetch(path, {
    ...options,
    mode: 'same-origin',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 404 || response.status === 410) throw Error('expired');
  if (response.status === 429) throw Error('limited');
  if (!response.ok) throw Error('unavailable');
  const expires = Number(response.headers.get('X-Recap-Expires'));
  if (!Number.isSafeInteger(expires) || expires <= 0) throw Error('unavailable');
  return { response, expires };
}

export async function shorten(full, signal) {
  if (!/^#v[123]\.[\w-]+$/.test(full) || full.length >= 14000) throw Error('invalid');
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const { key, path } = await material(bytes);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(full),
  );
  const body = new Uint8Array(iv.byteLength + encrypted.byteLength);
  body.set(iv);
  body.set(new Uint8Array(encrypted), iv.length);
  const { expires } = await request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body,
    signal,
  });
  return { hash: prefix + base64url(bytes), expires };
}

export async function expand(hash, signal) {
  if (!/^#s\.[\w-]{22}$/.test(hash)) throw Error('invalid');
  const token = hash.slice(prefix.length);
  const bytes = Uint8Array.from(atob(token.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );
  if (base64url(bytes) !== token) throw Error('invalid');
  const { key, path } = await material(bytes);
  const { response, expires } = await request(path, { signal });
  const body = new Uint8Array(await response.arrayBuffer());
  if (body.length <= 28 || body.length > maxBytes) throw Error('invalid');
  const full = new TextDecoder().decode(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.subarray(0, 12) }, key, body.subarray(12)),
  );
  if (!/^#v[123]\.[\w-]+$/.test(full)) throw Error('invalid');
  return { full, expires };
}
