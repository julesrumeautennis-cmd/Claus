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
    { id: 'M2', detail: 'Exemple isolé de la conversation.', citation: 'Je prends le carton.', auteur: 'Jo' },
  ]);
});

test('a conversation pair contains the second speaker’s actual words and stays within one chat', async () => {
  const extraits = [
    { id: 'M1', texte: 'On vote ?', auteur: 'Lou', source: 'Famille' },
    { id: 'M2', texte: 'Je vais chercher les bulletins.', auteur: 'Jo', source: 'Famille' },
    { id: 'M3', texte: 'On ferme.', auteur: 'Alix', source: 'Privé' },
  ];
  const read = async () => ({ indices: [
    { id: 'M1', citation: 'On vote ?', detail: 'Lou propose.', suite: 'M2' },
    { id: 'M2', citation: 'les bulletins', detail: 'Jo agit.', suite: 'M3' },
  ] });
  const result = await readConversation({ ...frame, extraits }, { ...config, chatReader: 'lecteur' }, signal, read);
  const pairs = result.material.indices.filter((x) => x.apres);
  assert.deepEqual(pairs.map((x) => [x.apres, x.id, x.auteur, x.citation]), [
    ['M1', 'M2', 'Jo', 'Je vais chercher les bulletins.'],
  ]);
});

test('a failed synopsis keeps the verified notes available and cancellation is respected', async () => {
  const { planDinner } = await import('../lib/intrigue.mjs');
  const material = { indices: [{ id: 'M1' }] };
  const router = { router: true, reader: 'lecteur' };
  assert.equal(await planDinner(material, router, signal, async () => ({})), null);
  assert.equal(await planDinner(material, router, signal, async () => { throw Error('indisponible'); }), null);
  const controller = new AbortController();
  await assert.rejects(planDinner(material, router, controller.signal, async () => {
    controller.abort();
    controller.signal.throwIfAborted();
  }), { name: 'AbortError' });
});

test('the editor changes only requested prose and keeps citations and other scenes intact', async () => {
  const { editContinuity } = await import('../lib/intrigue.mjs');
  const story = { title:'Le vote', opening:'Qui coupe ?', lastLine:'La tarte.',
    acts: ['A','B','C','D'].map(body=>({body,refs:['M1']})) };
  const material = { indices: [{ id:'M1' }], convives:[], ton:'piquant' };
  const mock = async ({ model, material }) => model === 'lecteur'
    ? { corrections: [{passage:'3',consigne:'Montrer le vote.'}, {passage:'chute',consigne:'En annoncer le résultat.'}] }
    : { '3': 'Jo retourne les bulletins.', chute: 'Élu à la vaisselle.', '1':'intrus' };
  const edited = await editContinuity(story,material,{M1:{text:'On vote.'}},
    {router:true, reader:'lecteur'},signal,mock);
  assert.deepEqual(edited.acts.map(a=>a.body), ['A','B','Jo retourne les bulletins.','D']);
  assert.deepEqual(edited.acts[2].refs,['M1']);
  assert.equal(edited.lastLine,'Élu à la vaisselle.');
  assert.equal(story.lastLine,'La tarte.');
});
