import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChat } from '../dist/engine.js';
import { readExport } from '../dist/import.js';
import { zipSync, strToU8 } from '../dist/vendor/fflate.js';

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
test('ZIP selection: _chat.txt preferred; ambiguous archives require a selection', async () => {
  const packet = zipSync({ '_chat.txt': strToU8('A: Salut'), 'media.jpg': new Uint8Array(12) });
  assert.equal(await readExport(new File([packet], 'extrait.zip')), 'A: Salut');
  const bad = zipSync({ 'a.txt': strToU8('a'), 'b.txt': strToU8('b') });
  await assert.rejects(readExport(new File([bad], 'double.zip')), /une discussion/);
});
test('automatic order uses an unambiguous date later in each export', () => {
  const chat = '[03/05/26, 8:00 PM] Alex: Salut\n[12/24/26, 8:01 PM] Sam: À table';
  assert.deepEqual(
    parseChat(chat).map((m) => m.date),
    ['2026-03-05 20:00', '2026-12-24 20:01'],
  );
  assert.equal(parseChat(chat.replace('12/24', '24/12'))[0].date, '2026-05-03 20:00');
  assert.equal(parseChat('[2026-12-24, 08:00] Sam: Salut')[0].date, '2026-12-24 08:00');
});
test('ambiguous dates respect a manual choice and failures identify the timestamp', () => {
  const chat = '[03/05/26, 14:35] Sam: Salut';
  assert.equal(parseChat(chat)[0].date, '2026-05-03 14:35');
  assert.equal(parseChat(chat, 'mdy')[0].date, '2026-03-05 14:35');
  assert.throws(
    () => parseChat(chat + '\n[12/24/26, 18:00] Sam: À table', 'dmy'),
    /ligne 2 \(12\/24\/26\).*automatique/,
  );
  assert.throws(() => parseChat('[31/02/26, 18:00] Sam: À table'), /ligne 1 \(31\/02\/26\)/);
});
