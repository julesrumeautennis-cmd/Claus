import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChat, analyze, allMessages, directPairs } from '../dist/engine.js';
import { attachSource, readExport } from '../dist/import.js';
import { zipSync, strToU8 } from '../dist/vendor/fflate.js';
import { demoMeal, emptyMeal } from '../dist/demo.js';

test('iOS, Android, multiline, system notices and media', () => {
  const chat =
    '\u200e[24/12/2025, 18:32:50] Mamie: Bonsoir\nUne autre ligne\n[24/12/2025, 18:40:00] Messages are encrypted.\n24/12/2025, 18:42 - Paul: À table !\n24/12/2025, 18:45 - Paul: <Média omis>';
  assert.deepEqual(parseChat(chat), [
    { date: '2025-12-24 18:32', person: 'Mamie', text: 'Bonsoir\nUne autre ligne' },
    { date: '2025-12-24 18:42', person: 'Paul', text: 'À table !' },
  ]);
});
test('US dates, AM/PM and plain copy/paste', () => {
  assert.equal(parseChat('[12/24/25, 12:02 AM] A: ok', 'mdy')[0].date, '2025-12-24 00:02');
  assert.equal(parseChat('[12/24/25, 2:02 PM] A: ok', 'mdy')[0].date, '2025-12-24 14:02');
  assert.throws(() => parseChat('31/02/25, 12:30 - A: ok'));
  assert.equal(parseChat('A: Salut\nB: Bonjour')[1].person, 'B');
});
test('a whole duplicate is rejected, overlapping files do not add contexts; a removed original leaves the second export usable', () => {
  const n = demoMeal(),
    original = n.sources[0];
  assert.throws(() => attachSource(n, { ...original, id: 'copy' }), /déjà/);
  const extra = { person: 'cam', date: '2026-11-22 18:32', text: 'Encore une photo ?' };
  attachSource(n, { ...original, id: 'extra', messages: [...original.messages.slice(2), extra] });
  assert.equal(n.sources.at(-1).thread, original.id);
  assert.equal(analyze(n).find((r) => r.id === 'photo').contexts, 1);
  assert.equal(allMessages(n).length, 13);
  n.sources = n.sources.filter((s) => s.id !== original.id);
  assert.equal(analyze(n).find((r) => r.id === 'photo').evidence.length, 3);
});
test('group activity is never evidence of a direct conversation', () => {
  const n = demoMeal();
  assert.deepEqual(directPairs(n), [['cam', 'mamie']]);
  n.sources = n.sources.filter((s) => s.kind === 'group');
  assert.deepEqual(directPairs(n), []);
  assert.equal(analyze(n).find((r) => r.id === 'buche').level, 'Sujet récurrent');
});
test('a new family-specific topic is grounded in recurring text, silent people are excluded', () => {
  const n = emptyMeal();
  n.guests = [
    { id: 'a', name: 'Léa' },
    { id: 'b', name: 'Marc' },
    { id: 'c', name: 'Kim' },
  ];
  n.sources = [
    {
      id: 'g',
      kind: 'group',
      messages: [
        { person: 'a', text: 'Je reprends le puzzle.', date: '' },
        { person: 'b', text: 'Le puzzle est dans ma voiture.', date: '' },
      ],
    },
  ];
  const [result] = analyze(n);
  assert.equal(result.id, 'libre-puzzle');
  assert.deepEqual(result.people, ['a', 'b']);
  n.sources = [];
  assert.deepEqual(analyze(n), []);
});
test('multiple notes from the same guest count as one context', () => {
  const n = demoMeal();
  attachSource(n, {
    id: 'note2',
    kind: 'note',
    by: 'paul',
    messages: [{ person: 'paul', date: '', text: 'Ma belote reste dans le sac.' }],
  });
  assert.equal(n.sources.at(-1).thread, 'paul-note');
  assert.equal(analyze(n).find((r) => r.id === 'jeux').contexts, 2);
});
test('weak and conflicting evidence is signalled', () => {
  const n = demoMeal();
  n.sources = [
    {
      id: 'g',
      kind: 'group',
      messages: [{ person: 'cam', text: 'Pas de bûche pour moi.', date: '' }],
    },
  ];
  const [r] = analyze(n);
  assert.equal(r.level, 'Piste isolée');
  assert.equal(r.disputed, true);
});
test('ZIP selection: _chat.txt preferred; ambiguous archives require a selection', async () => {
  const packet = zipSync({ '_chat.txt': strToU8('A: Salut'), 'media.jpg': new Uint8Array(12) });
  assert.equal(await readExport(new File([packet], 'extrait.zip')), 'A: Salut');
  const bad = zipSync({ 'a.txt': strToU8('a'), 'b.txt': strToU8('b') });
  await assert.rejects(readExport(new File([bad], 'double.zip')), /une discussion/);
});
