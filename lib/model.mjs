import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const dir = fileURLToPath(new URL('../.runtime/', import.meta.url));
const executable = dir + 'llama-b12909/llama-server',
  weights = dir + 'ministral.gguf';
const port = Number(process.env.LLAMA_PORT || 19266);
const remote = process.env.MODEL_BASE_URL?.replace(/\/$/, '');
const base = remote || 'http://127.0.0.1:' + port + '/v1';
export const modelName = process.env.MODEL_NAME || 'reveillon';
export const locationLabel = remote
  ? 'service de génération configuré par cette application'
  : 'modèle hébergé sur le serveur de cette application';
const localToken = randomBytes(32).toString('hex');
let child, starting;
async function boot() {
  if (remote) return;
  if (!existsSync(executable) || !existsSync(weights))
    throw Error('Le moteur du récit doit être configuré sur le serveur.');
  if (starting) return starting;
  starting = (async () => {
    const processHandle = spawn(
      executable,
      [
        '-m',
        weights,
        '--host',
        '127.0.0.1',
        '--port',
        String(port),
        '--alias',
        modelName,
        '--api-key',
        localToken,
        '-c',
        '16384',
        '-np',
        '1',
        '--jinja',
        '--no-webui',
        '--no-warmup',
        '--sleep-idle-seconds',
        '180',
        '--cache-ram',
        '0',
        '--log-disable',
      ],
      { stdio: 'ignore' },
    );
    child = processHandle;
    let failed = false;
    processHandle.on('error', () => {
      failed = true;
    });
    processHandle.on('exit', () => {
      failed = true;
      if (child === processHandle) {
        child = undefined;
        starting = undefined;
      }
    });
    for (let i = 0; i < 90; i++) {
      if (failed) throw Error('Le moteur local n’a pas pu démarrer.');
      try {
        if (
          (
            await fetch(base + '/models', {
              headers: { Authorization: 'Bearer ' + localToken },
              signal: AbortSignal.timeout(1000),
            })
          ).ok
        )
          return;
      } catch {}
      await delay(400);
    }
    processHandle.kill();
    throw Error('Le moteur met trop de temps à démarrer.');
  })();
  try {
    await starting;
  } catch (e) {
    starting = undefined;
    throw e;
  }
}
export function shutdownModel() {
  child?.kill();
}
export async function generate({
  system,
  material,
  schema,
  signal,
  maxTokens = 3600,
  formatReminder = '',
}) {
  await boot();
  signal.throwIfAborted();
  const headers = { 'Content-Type': 'application/json' };
  if (!remote || process.env.MODEL_API_KEY)
    headers.Authorization = 'Bearer ' + (remote ? process.env.MODEL_API_KEY : localToken);
  const res = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model: modelName,
      temperature: 0.72,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        {
          role: 'user',
          content: JSON.stringify(material) + (formatReminder ? '\n' + formatReminder : ''),
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'histoire_du_reveillon', schema, strict: true },
      },
    }),
  });
  if (!res.ok) throw Error('Le moteur de rédaction est temporairement indisponible.');
  const result = await res.json();
  return JSON.parse(result.choices?.[0]?.message?.content || '');
}
