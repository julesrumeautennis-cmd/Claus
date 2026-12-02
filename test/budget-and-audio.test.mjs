import test from 'node:test';
import assert from 'node:assert/strict';
import { fundedRequest } from '../lib/budget.mjs';
import { transcribeRequest } from '../lib/transcribe.mjs';
import { requestStory } from '../dist/story-request.js';

const signal = new AbortController().signal;
const denied = (message, metadata = {}) =>
  Response.json({ error: { message, metadata } }, { status: 402, headers: { 'retry-after': '0' } });
test('credit checks reduce the output reservation or wait only for transient concurrency', async () => {
  const limits = [];
  const run = await fundedRequest(
    async (n) => {
      limits.push(n);
      if (limits.length === 1) return denied('try later', { reason: 'in_flight_budget_exhausted' });
      if (limits.length === 2) return denied('You can only afford 2,500 tokens.');
      return new Response('ok');
    },
    4200,
    signal,
  );
  assert.equal(run.status, 200);
  assert.deepEqual(limits, [4200, 4200, 2500]);
  await assert.rejects(
    fundedRequest(
      () => denied('No budget', { limit_source: 'openrouter_key_limit' }),
      3000,
      signal,
    ),
    { kind: 'key' },
  );
});
test('all 2397 original messages survive a direct writer budget refusal before the final composition', async (t) => {
  const messages = Array.from({ length: 2397 }, (_, i) => ({
    source: 'Famille',
    person: i % 4,
    text: 'Tour de table ' + i,
  }));
  const seen = [];
  let direct = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === '/api/story') {
      direct++;
      return Response.json(
        { code: 'budget_balance', error: 'Crédit insuffisant' },
        { status: 402 },
      );
    }
    if (url === '/api/read') {
      for (const m of body.group) seen.push(m.texte);
      const first = body.group[0];
      return Response.json({
        indices: [{ id: first.id, citation: first.texte, detail: 'Tour de table.' }],
      });
    }
    assert.equal(url, '/api/compose');
    assert.equal(body.count, 2397);
    assert.ok(body.blocks > 1);
    return Response.json({ refs: { M1: {} } });
  });
  const form = {
    messages,
    people: ['Jo', 'Sam', 'Lou', 'Alix'].map((name) => ({ name, trait: '' })),
    menu: '',
    memory: '',
    ritual: '',
    place: '',
    tone: 'piquant',
  };
  const out = await requestStory(form, { readerBytes: 150000, writerBytes: 800000 }, signal);
  assert.equal(direct, 1);
  assert.deepEqual(
    seen,
    messages.map((m) => m.text),
  );
  assert.equal(out.refs.M1.text, messages[0].text);
});
test('transcription forwards only a bounded French voice clip and returns editable text', async () => {
  const request = (body, type) =>
    new Request('https://claus.example/api/transcribe', {
      method: 'POST',
      body,
      headers: { 'Content-Type': type },
    });
  const config = { router: true, key: 'test-key' };
  const ok = await transcribeRequest(
    request('audio fictif', 'audio/mp4;codecs=mp4a.40.2'),
    config,
    async (_url, init) => {
      const data = JSON.parse(init.body);
      assert.match(data.messages[0].content, /en français/);
      assert.equal(data.messages[1].content[0].input_audio.format, 'm4a');
      return Response.json({ choices: [{ message: { content: '  Elle rit souvent. ' } }] });
    },
  );
  assert.deepEqual(await ok.json(), { text: 'Elle rit souvent.' });
  const never = () => assert.fail('unexpected paid call');
  assert.equal((await transcribeRequest(request('x', 'text/plain'), config, never)).status, 415);
  assert.equal(
    (await transcribeRequest(request(new Uint8Array(2097153), 'audio/webm'), config, never)).status,
    413,
  );
});
