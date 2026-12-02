import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, addChat, removeSource, payload } from '../dist/session.js';
import { prepare, validStory } from '../lib/story.mjs';

test('independent new visitors start with an empty roster', async () => {
  const a = blank(),
    b = blank();
  await addChat(a, 'Paul : Je viens à Noël.\nLéa : Je prends la bûche.', 'Famille');
  assert.equal(a.guests.length, 2);
  assert.equal(b.guests.length, 0);
});
test('a duplicate export is rejected before the roster changes', async () => {
  const d = blank(),
    chat = 'Léa : Je viens pour la belote.';
  await addChat(d, chat, 'Famille');
  await assert.rejects(addChat(d, chat, 'Copie'), /déjà/);
  assert.equal(d.sources.length, 1);
  assert.equal(d.guests.length, 1);
});
test('alias mapping and exclusion are applied before any excerpt leaves the browser', async () => {
  const d = blank();
  await addChat(d, 'Maman : Une raclette.\nVoisin : confidentiel', 'Groupe');
  await addChat(d, 'Sylvie : Je prends le fromage.', 'Duo');
  const mother = d.guests[0];
  mother.name = 'Sylvie';
  d.guests[1].included = false;
  d.guests[2].included = false;
  d.sources[1].mapping[0] = mother.id;
  const out = payload(d);
  assert.equal(out.people.length, 1);
  assert.equal(out.messages.length, 2);
  assert.ok(out.messages.every((m) => m.person === 0));
  assert.doesNotMatch(JSON.stringify(out), /confidentiel|Voisin/);
});
test('removing an upload removes its excerpts and orphaned automatic guests', async () => {
  const d = blank();
  await addChat(d, 'Paul : Mon appareil.', 'Famille');
  const id = d.sources[0].id;
  d.guests.push({ id: 'manual', name: 'Léa', trait: '', manual: true, included: true });
  removeSource(d, id);
  assert.deepEqual(payload(d).messages, []);
  assert.equal(d.guests.length, 1);
});
test('a new or upgraded export retains every message, including repeats and long turns', async () => {
  const draft = blank();
  const lines = Array.from({ length: 1800 }, (_, i) =>
    i === 750 ? 'Léa : ' + '🎄'.repeat(600) + 'fin' : 'Paul : Tour ' + i,
  );
  lines.push('Paul : Oui', 'Paul : Oui');
  const raw = lines.join('\n');
  await addChat(draft, raw, 'Famille');
  const source = draft.sources[0],
    original = payload(draft);
  assert.equal(original.messages.length, 1802);
  assert.equal(prepare(original).material.extraits[750].texte, '🎄'.repeat(600) + 'fin');
  assert.deepEqual(
    original.messages.slice(-2).map((m) => m.text),
    ['Oui', 'Oui'],
  );
  delete source.messages;
  source.selected = [];
  assert.throws(() => payload(draft), /réimporte/);
  await addChat(draft, raw, 'Copie');
  assert.equal(source.id, draft.sources[0].id);
  assert.deepEqual(payload(draft), original);
});
test('a questionnaire alone supplies witnesses for the story, missing data is reported', () => {
  const d = blank();
  d.guests.push({ id: 't', name: 'Lou', manual: true, included: true, trait: '' });
  assert.throws(() => prepare(payload(d)), /détail/);
  d.menu = 'Raclette';
  const { refs, material } = prepare(payload(d));
  assert.equal(refs.C1.text, 'Raclette');
  assert.equal(material.convives[0].nom, 'Lou');
});
test('model output must cover every guest, all four acts and existing references', () => {
  const material = { convives: [{ id: 'P1' }] },
    refs = { C1: { label: 'Menu', text: 'Raclette' } };
  const s = {
    title: 'Le poêlon',
    opening: 'Lou entre.',
    cast: [{ person: 'P1', line: 'Lou arrive.' }],
    acts: Array.from({ length: 4 }, () => ({
      title: 'La tablée',
      body: 'Le fromage fond.',
      refs: ['C1'],
    })),
    lastLine: 'Qui reprend ?',
  };
  assert.equal(validStory(s, material, refs), true);
  s.acts[1].refs = ['M99'];
  assert.equal(validStory(s, material, refs), false);
});
