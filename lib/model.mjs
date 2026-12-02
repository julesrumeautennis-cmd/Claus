import { fundedRequest } from './budget.mjs';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const dir = fileURLToPath(new URL('../.runtime/', import.meta.url));
const executable = dir + 'llama-b12909/llama-server',
  weights = dir + 'ministral.gguf';
const port = Number(process.env.LLAMA_PORT || 19266);
const localToken = randomBytes(32).toString('hex');
let child, starting;
async function boot({ remote, base, writer }) {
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
        writer,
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
  config,
  model = config.writer,
}) {
  const { remote, base, key, router } = config;
  if (router && !key)
    throw Error(
      'Ajoute ta clé OPENROUTER_API_KEY dans le .env du serveur, puis relance la rédaction.',
    );
  await boot(config);
  signal.throwIfAborted();
  const headers = { 'Content-Type': 'application/json' };
  if (!remote || key) headers.Authorization = 'Bearer ' + (remote ? key : localToken);
  const res = await fundedRequest(
    (tokenLimit) =>
      fetch(base + '/chat/completions', {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify({
          model,
          ...(router
            ? { transforms: [], provider: { require_parameters: true } }
            : { temperature: 0.72 }),
          ...(router &&
          [
            'anthropic/claude-sonnet-5.5',
            'google/gemini-3.8-flash',
            'openai/gpt-6.2-astra',
          ].includes(model)
            ? { reasoning: { effort: 'low', exclude: true } }
            : {}),
          max_tokens: tokenLimit,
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
      }),
    maxTokens,
    signal,
  );
  if (!res.ok) {
    if (res.status === 401 || res.status === 403)
      throw Error('Le fournisseur a refusé l’accès. Vérifie la clé et les modèles autorisés.');
    if (res.status === 429)
      throw Error('Le fournisseur reçoit trop de demandes. Réessaie dans un moment.');
    throw Error(
      'Le modèle ' +
        model +
        ' a refusé la demande (HTTP ' +
        res.status +
        '). Tes réponses sont conservées.',
    );
  }
  const result = await res.json();
  if (result.error || result.choices?.[0]?.finish_reason === 'error')
    throw Error('La génération a été interrompue par le fournisseur.');
  return JSON.parse(result.choices?.[0]?.message?.content || '');
}
