import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const envFile = new URL('../.env', import.meta.url);
export function modelConfig() {
  let file = {};
  try {
    file = parseEnv(readFileSync(envFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const env = { ...file, ...process.env };
  const custom = env.MODEL_BASE_URL?.replace(/\/$/, '');
  const router = custom
    ? custom === 'https://openrouter.ai/api/v1'
    : Object.hasOwn(env, 'OPENROUTER_API_KEY');
  const remote = router || Boolean(custom);
  const writer = remote
    ? env.MODEL_NAME || (router ? 'anthropic/claude-sonnet-5.5' : 'reveillon')
    : 'reveillon';
  const reader = router
    ? env.READING_MODEL || 'google/gemini-2.5-flash-lite'
    : process.env.READING_MODEL || writer;
  const bytes = (setting, fallback) => {
    const value = Number(setting || fallback);
    if (!Number.isSafeInteger(value) || value < 4096)
      throw Error('La limite de contexte du modèle doit être au moins de 4096 octets.');
    return value;
  };
  // Budgets cover user material. Leave ample room for instructions, schemas and output.
  const knownLong = (model) =>
    router &&
    ['anthropic/claude-sonnet-5.5', 'google/gemini-3.8-flash', 'openai/gpt-6.2-astra'].includes(
      model,
    );
  return {
    remote,
    router,
    writer,
    reader,
    chatReader: router ? reader : null,
    key: router ? env.OPENROUTER_API_KEY : env.MODEL_API_KEY,
    base:
      custom ||
      (router
        ? 'https://openrouter.ai/api/v1'
        : 'http://127.0.0.1:' + (env.LLAMA_PORT || 19266) + '/v1'),
    writerBytes: bytes(env.WRITER_INPUT_BYTES, knownLong(writer) ? 800000 : 9000),
    readerBytes: bytes(
      env.READER_INPUT_BYTES,
      reader === 'google/gemini-2.5-flash-lite' ? 64000 : knownLong(reader) ? 150000 : 9000,
    ),
    processor: router
      ? 'OpenRouter (lecture par ' + reader + ', rédaction par ' + writer + ')'
      : remote
        ? 'API configurée (' + writer + ')'
        : 'modèle local Ministral 3 8B',
  };
}
