import { Readable } from 'node:stream';
import { transcribeRequest } from './lib/transcribe.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
import { prepare, writeStory, InputError } from './lib/story.mjs';
import { modelConfig } from './lib/config.mjs';
import { shutdownModel } from './lib/model.mjs';
const root = fileURLToPath(new URL('./dist/', import.meta.url)),
  port = Number(process.env.PORT || 2026),
  host = process.env.HOST || '127.0.0.1';
const allowedOrigin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : null;
if (!['127.0.0.1', 'localhost', '::1'].includes(host) && !allowedOrigin)
  throw Error('Définissez PUBLIC_ORIGIN pour une écoute réseau.');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};
let active = 0;
const server = http.createServer(async (req, res) => {
  const json = (status, value) => {
    if (res.destroyed) return;
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  try {
    const target = new URL(req.url, 'http://localhost');
    if (
      !allowedOrigin &&
      !['127.0.0.1', 'localhost'].includes((req.headers.host || '').split(':')[0])
    )
      return json(403, { error: 'Adresse inconnue.' });
    if (target.pathname === '/api/info' && req.method === 'GET')
      return json(200, { processor: modelConfig().processor });
    const audio = target.pathname === '/api/transcribe';
    if ((audio || target.pathname === '/api/story') && req.method === 'POST') {
      const same = allowedOrigin || 'http://' + req.headers.host;
      if (
        req.headers.origin !== same ||
        (!audio && !req.headers['content-type']?.startsWith('application/json'))
      )
        return json(403, { error: 'Origine de la demande invalide.' });
      if (active >= Number(process.env.MAX_STORIES || 3))
        return json(429, {
          error:
            'Claus écrit déjà plusieurs histoires. Réessaie dans un instant, tes réponses sont gardées.',
        });
      if (audio) {
        active++;
        const stop = new AbortController();
        res.once('close', () => {
          if (!res.writableEnded) stop.abort();
        });
        try {
          const upload = new Request('http://localhost/api/transcribe', {
            method: 'POST',
            headers: { 'content-type': req.headers['content-type'] || '' },
            body: Readable.toWeb(req),
            duplex: 'half',
            signal: stop.signal,
          });
          const out = await transcribeRequest(upload, modelConfig());
          return json(out.status, await out.json());
        } finally {
          active--;
        }
      }
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 144 * 1024 * 1024)
          return json(413, { error: 'Le dossier est trop volumineux.' });
        chunks.push(chunk);
      }
      let data;
      try {
        data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return json(400, { error: 'Questionnaire illisible.' });
      }
      const dossier = prepare(data);
      if (active >= Number(process.env.MAX_STORIES || 3))
        return json(429, { error: 'Plusieurs récits sont en cours. Réessaie dans un instant.' });
      const controller = new AbortController(),
        deadline = setTimeout(() => controller.abort(), 30 * 60 * 1000);
      res.once('close', () => {
        if (!res.writableEnded) controller.abort();
      });
      active++;
      try {
        return json(200, await writeStory(dossier, controller.signal));
      } catch (err) {
        return json(503, {
          error:
            err instanceof SyntaxError
              ? 'Claus a rendu une page incomplète. Réessaie.'
              : controller.signal.aborted
                ? 'La rédaction a pris trop de temps. Tes réponses sont conservées.'
                : err.message,
        });
      } finally {
        active--;
        clearTimeout(deadline);
      }
    }
    if (!['GET', 'HEAD'].includes(req.method)) return json(405, { error: 'Méthode indisponible.' });
    const path = resolve(
      root,
      '.' + (target.pathname === '/' ? '/index.html' : decodeURIComponent(target.pathname)),
    );
    if (!path.startsWith(resolve(root) + sep)) return json(404, { error: 'Page introuvable.' });
    const body = await readFile(path);
    res.writeHead(200, {
      'Content-Type': types[extname(path)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (err) {
    json(
      err instanceof InputError ? 400 : err.code === 'ENOENT' || err.code === 'EISDIR' ? 404 : 500,
      {
        error: err instanceof InputError ? err.message : 'Impossible de terminer cette opération.',
      },
    );
  }
});
process.on('SIGINT', () => {
  shutdownModel();
  process.exit(0);
});
process.on('SIGTERM', () => {
  shutdownModel();
  process.exit(0);
});
server.listen(port, host, () =>
  console.log(
    'Noël 2026 · http://' +
      (host === '127.0.0.1' ? 'localhost' : host) +
      ':' +
      server.address().port,
  ),
);
