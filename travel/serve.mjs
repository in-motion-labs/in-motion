import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
};

// Only expose static build products, even when the project contains local files.
const assets = new Map();
for (const file of await readdir('dist', { withFileTypes: true })) {
  if (file.isFile() && Object.hasOwn(types, extname(file.name))) assets.set('/' + file.name, file.name);
}
assets.set('/', 'index.html');
if (assets.has('/assistant.html')) assets.set('/assistant', 'assistant.html');
const headers = Object.fromEntries(
  (await readFile('dist/_headers', 'utf8'))
    .split('\n')
    .filter((line) => /^\s+[\w-]+:/.test(line))
    .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]),
);
const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  const file = assets.get(req.url.split('?')[0]);
  if (!file) return res.writeHead(404).end();
  try {
    const data = await readFile('dist/' + file);
    res.writeHead(200, { ...headers, 'Content-Type': types[extname(file)] });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(process.env.PORT || 8790), '127.0.0.1', () => {
  console.log('Travel in Motion is ready at http://127.0.0.1:' + server.address().port + '/');
});
