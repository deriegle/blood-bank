import { createApi } from './api.mjs';
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8'
};

export async function siteServer(directory) {
  const base = await realpath(directory);
  await stat(join(base, 'index.html'));
  const api = createApi(JSON.parse(await readFile(join(base, '../data/catalog.json'), 'utf8')));
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    }
    try {
      const path = decodeURIComponent(request.url.split('?')[0]);
      if (!path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) {
        return response.writeHead(400).end('Invalid path');
      }
      if (path.startsWith('/api/')) {
        const result = api(new URL(request.url, 'http://localhost'), request.method);
        response.writeHead(result.status, Object.fromEntries(result.headers));
        return response.end(request.method === 'HEAD' ? undefined : await result.text());
      }
      // Resolve directory previews without exposing directory listings.
      if (/^\/[a-z0-9-]+$/.test(path)) {
        const index = join(base, path, 'index.html');
        if (await stat(index).then(s => s.isFile(), () => false)) {
          const { search } = new URL(request.url, 'http://localhost');
          return response.writeHead(308, { Location: path + '/' + search }).end();
        }
      }
      const file = await realpath(join(base, path, path.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(base + sep) || !(await stat(file)).isFile()) {
        return response.writeHead(404).end('Not found');
      }
      const data = await readFile(file);
      response.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Content-Length': data.length,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache'
      });
      response.end(request.method === 'HEAD' ? undefined : data);
    } catch (error) {
      if (error instanceof URIError || error.code === 'ERR_INVALID_ARG_VALUE') {
        return response.writeHead(400).end('Invalid path');
      }
      response.writeHead(404).end('Not found');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const server = await siteServer(dist);
  server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
    console.log(`Blood Bank at http://127.0.0.1:${server.address().port}/`);
  });
}
