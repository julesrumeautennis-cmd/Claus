import { mkdir, stat, rename, rm, mkdtemp } from 'node:fs/promises';
import { createWriteStream, createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
if (process.platform !== 'darwin' || process.arch !== 'arm64')
  throw Error(
    'Sur cette plateforme, configurez MODEL_BASE_URL et MODEL_NAME pour utiliser votre serveur de génération.',
  );
const root = fileURLToPath(new URL('../.runtime/', import.meta.url));
await mkdir(root, { recursive: true });
const tmp = await mkdtemp(join(root, 'installation-'));
async function checksum(file) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
async function download(url, name, expected) {
  const dest = join(tmp, name);
  const response = await fetch(url);
  if (!response.ok) throw Error('Téléchargement indisponible : ' + response.status);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(dest));
  if ((await checksum(dest)) !== expected) throw Error('Empreinte SHA-256 inattendue pour ' + name);
  return dest;
}
try {
  const binary = join(root, 'llama-b12909', 'llama-server');
  if (!(await stat(binary).catch(() => null))) {
    console.log('Téléchargement de llama.cpp pour Mac Apple Silicon…');
    const tar = await download(
      'https://github.com/ggml-org/llama.cpp/releases/download/b12909/llama-b12909-bin-macos-arm64.tar.gz',
      'runtime.tar.gz',
      '13b33f7ce475c97b9030c3873a8d1d0bbbfee70544ea2d177395fb962edddd73',
    );
    execFileSync('tar', ['-xzf', tar, '-C', tmp]);
    await rename(join(tmp, 'llama-b12909'), join(root, 'llama-b12909'));
  }
  const weights = join(root, 'ministral.gguf'),
    expected = '33e7a72cf5e6e2cfc2f2847075acc013d68bba023e35310cef86b5cf8fdca761';
  const size = (await stat(weights).catch(() => null))?.size;
  if (size !== 5198911904 || (await checksum(weights)) !== expected) {
    console.log('Téléchargement de Ministral 3 8B, environ 5,2 Go…');
    const model = await download(
      'https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512-GGUF/resolve/0102285ad796bd99af90f58de616092e5630e970/Ministral-3-8B-Instruct-2512-Q4_K_M.gguf',
      'ministral.gguf',
      expected,
    );
    await rename(model, weights);
  }
  console.log('Le modèle de Noël 2026 est prêt.');
} finally {
  await rm(tmp, { recursive: true, force: true });
}
