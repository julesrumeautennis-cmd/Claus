import test from 'node:test';
import assert from 'node:assert/strict';
import { readConversation } from '../lib/reading.mjs';

const config = { readerBytes: 4096, writerBytes: 4096, reader: 'lecteur' };
const signal = new AbortController().signal;
const frame = { ton: 'complice', convives: [{ id: 'P1', nom: 'Lou' }], contexte: [] };
test('the writer receives the whole original conversation when it fits', async () => {
  const material = { ...frame, extraits: [{ id: 'M1', texte: 'Tarte aux pommes' }] };
  const r = await readConversation(material, config, signal, () =>
    assert.fail('unexpected reader'),
  );
  assert.equal(r.material, material);
  assert.equal(r.blocks, 0);
});
test('all turns and every part of an oversized turn reach the reader before synthesis', async () => {
  const extraits = Array.from({ length: 180 }, (_, i) => ({
    id: 'M' + (i + 1),
    auteur: 'Lou',
    texte: i === 22 ? '🎄'.repeat(9000) : ('Tour ' + i + ' épice ').repeat(16),
  }));
  const seen = new Map();
  let reductions = 0;
  async function read({ material: group, model }) {
    assert.equal(model, 'lecteur');
    assert.ok(Buffer.byteLength(JSON.stringify(group)) <= config.readerBytes);
    if (!Object.hasOwn(group[0], 'texte')) {
      reductions++;
      return { indices: [group[0]] };
    }
    for (const e of group) seen.set(e.id, (seen.get(e.id) || '') + e.texte);
    return {
      indices: group
        .slice(0, 8)
        .map((e) => ({
          id: e.id,
          detail: 'Indice de table '.repeat(10),
          citation: [...e.texte].slice(0, 10).join(''),
        })),
    };
  }
  const r = await readConversation({ ...frame, extraits }, config, signal, read);
  assert.ok(r.blocks > 1);
  assert.ok(reductions > 0);
  assert.deepEqual(
    [...seen],
    extraits.map((m) => [m.id, m.texte]),
  );
  assert.ok(Buffer.byteLength(JSON.stringify(r.material)) <= config.writerBytes);
});
test('an unverified batch fails the whole story', async () => {
  const material = { ...frame, extraits: [{ id: 'M1', texte: 'bonjour'.repeat(2500) }] };
  const call = async () => ({
    indices: [{ id: 'M1', detail: 'Quelque chose', citation: 'inventé' }],
  });
  await assert.rejects(readConversation(material, config, signal, call), /invérifiable/);
});

test('a reply joined to a quote keeps only the original words and the original speaker', async () => {
  const material = { ...frame, extraits: [
    { id: 'M1', texte: 'Sur le côté sec !', auteur: 'Lou', source: 'Famille' },
    { id: 'M2', texte: 'Je prends le carton.', auteur: 'Jo', source: 'Famille' },
  ] };
  const read = async () => ({ indices: [
    { id: 'M1', detail: 'Lou précise le côté.', citation: 'Sur le côté sec !\nJe prends le carton.' },
    { id: 'M2', detail: 'Une invention', citation: 'Sur le côté sec !' },
  ] });
  const result = await readConversation(material, { ...config, chatReader: 'lecteur' }, signal, read);
  assert.deepEqual(result.material.indices, [
    { id: 'M1', detail: 'Lou précise le côté.', citation: 'Sur le côté sec !', auteur: 'Lou' },
  ]);
});
