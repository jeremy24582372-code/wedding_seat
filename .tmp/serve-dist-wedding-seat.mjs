import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve('dist');
const port = Number(process.env.PORT || 5195);
const base = '/wedding_seat/';
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.json', 'application/json; charset=utf-8'],
]);

function sendFile(response, filePath) {
  response.writeHead(200, { 'content-type': mime.get(extname(filePath)) || 'application/octet-stream' });
  createReadStream(filePath).pipe(response);
}

createServer((request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || '127.0.0.1'}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = base;
  if (!pathname.startsWith(base)) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  const relative = pathname.slice(base.length) || 'index.html';
  const candidate = normalize(join(root, relative));
  if (!candidate.startsWith(root)) {
    response.writeHead(403);
    response.end('forbidden');
    return;
  }
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    sendFile(response, candidate);
    return;
  }
  sendFile(response, join(root, 'index.html'));
}).listen(port, '127.0.0.1', () => {
  console.log(`dist server ready http://127.0.0.1:${port}${base}`);
});