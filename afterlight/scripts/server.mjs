import { createReadStream, realpathSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
};

// The game uses single byte ranges to stream and seek media.
function parseRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? { start, end } : null;
}

/** @param {string} directory Absolute or relative path to the built game. */
export function createGameServer(directory) {
  const root = realpathSync(directory);
  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    try {
      const pathname = decodeURIComponent(request.url.split('?')[0]);
      if (!pathname.startsWith('/') || /[\\\0]/.test(pathname) || pathname.split('/').some(part => part.startsWith('.'))) {
        response.writeHead(400).end();
        return;
      }
      const file = await realpath(join(root, pathname === '/' ? 'index.html' : pathname));
      if (!file.startsWith(root + sep)) {
        response.writeHead(403).end();
        return;
      }
      const info = await stat(file);
      if (!info.isFile()) {
        response.writeHead(404).end();
        return;
      }
      const etag = '"' + info.size.toString(16) + '-' + info.mtimeMs.toString(16) + '"';
      const modified = info.mtime.toUTCString();
      response.setHeader('Accept-Ranges', 'bytes');
      response.setHeader('ETag', etag);
      response.setHeader('Last-Modified', modified);
      // Asset URLs stay stable across local builds. Always revalidate cached copies.
      response.setHeader('Cache-Control', 'private, no-cache');
      const headers = request.headers;
      const validators = headers['if-none-match']?.split(/,\s*/);
      const fresh = validators
        ? validators.includes(etag) || validators.includes('*')
        : Date.parse(headers['if-modified-since']) >= Date.parse(modified);
      if (fresh) {
        response.writeHead(304).end();
        return;
      }

      let range;
      const ifRange = headers['if-range'];
      if (headers.range && (!ifRange || ifRange === etag || ifRange === modified)) {
        range = parseRange(headers.range, info.size);
        if (!range) {
          response.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
          return;
        }
        response.setHeader('Content-Range', 'bytes ' + range.start + '-' + range.end + '/' + info.size);
      }
      response.writeHead(range ? 206 : 200, {
        'Content-Type': types[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': range ? range.end - range.start + 1 : info.size,
      });
      if (request.method === 'HEAD') {
        response.end();
      } else {
        await pipeline(createReadStream(file, range), response);
      }
    } catch (error) {
      if (error instanceof URIError) {
        response.writeHead(400).end();
      } else if (response.headersSent) {
        // Navigating away while streaming an image can close the socket early.
        if (!['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes(error.code)) console.error(error);
        response.destroy();
      } else if (['ENOENT', 'ENOTDIR', 'ENAMETOOLONG'].includes(error.code)) {
        response.writeHead(404).end();
      } else {
        console.error(error);
        response.writeHead(500).end();
      }
    }
  });
}

export function gamePort(value = '4782') {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new RangeError('PORT must be an integer from 1 to 65535');
  }
  return port;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = gamePort(process.env.PORT);
  const server = createGameServer(join(import.meta.dirname, '..', 'dist'));
  server.listen(port, '127.0.0.1', () => console.log(`Afterlight is ready at http://127.0.0.1:${port}/`));
}
