// Static server rooted at repo root so /reference/ and /assets/ resolve. MIT.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav', '.css': 'text/css; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const port = Number(process.env.PORT || 8080);

const srv = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath === '/' ? '/reference/index.html' : urlPath;
  const full = path.resolve(ROOT, '.' + rel);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});
srv.listen(port, '127.0.0.1', () => {
  console.log(`Serving ${ROOT} at http://127.0.0.1:${port}/reference/index.html`);
});
