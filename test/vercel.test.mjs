import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../api/claus.mjs';
import { requestStory } from '../dist/story-request.js';

test('the deployed browser and functions read every block then reconnect citations to the original chat', async (t) => {
  const origin = 'https://claus.example';
  const model = 'http://model.invalid/v1';
  const env = {
    PUBLIC_ORIGIN: origin,
    PUBLIC_ALIAS_ORIGIN: 'https://claus.example-vercel.app',
    MODEL_BASE_URL: model,
    WRITER_INPUT_BYTES: '4200',
    READER_INPUT_BYTES: '4096',
  };
  for (const [name, value] of Object.entries(env)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() =>
      previous === undefined ? delete process.env[name] : (process.env[name] = previous),
    );
  }
  const info = await api.fetch(new Request(origin + '/api/claus?operation=info'));
  const { readingBudgets } = await info.json();
  const denied = await api.fetch(
    new Request(origin + '/api/story', { method: 'POST', body: '{}' }),
  );
  assert.equal(denied.status, 403);
  const alias = await api.fetch(
    new Request(origin + '/api/story', {
      method: 'POST',
      headers: { Origin: env.PUBLIC_ALIAS_ORIGIN, 'Content-Type': 'application/json' },
      body: '{}',
    }),
  );
  assert.equal(alias.status, 400);
  const seen = new Map();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('/api/')) {
      const request = new Request(origin + url, {
        ...options,
        headers: { ...options.headers, Origin: origin },
      });
      return api.fetch(request);
    }
    assert.equal(url, model + '/chat/completions');
    const prompt = JSON.parse(options.body);
    const material = JSON.parse(prompt.messages[1].content);
    let answer;
    if (Array.isArray(material)) {
      for (const x of material) seen.set(x.id, (seen.get(x.id) || '') + x.texte);
      const first = material[0];
      answer = {
        indices: [{ id: first.id, detail: 'Le dessert de Jo', citation: first.texte.slice(0, 12) }],
      };
    } else {
      const ref = material.indices[0].id;
      answer = {
        title: 'Le dessert de Jo',
        opening: 'Jo sort une tarte.',
        cast: [{ person: 'P1', line: 'Découpe la première part.' }],
        acts: Array.from({ length: 4 }, () => ({
          title: 'La tarte',
          body: 'Jo distribue les parts.',
          refs: [ref],
        })),
        lastLine: 'Le minuteur sonne enfin.',
      };
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
  });
  const messages = Array.from({ length: 70 }, (_, i) => ({
    person: 0,
    text: 'Tarte aux pommes ' + i + ' ' + 'A'.repeat(110),
    source: 'Famille',
  }));
  const form = {
    messages,
    people: [{ name: 'Jo', trait: '' }],
    menu: '',
    place: '',
    memory: '',
    ritual: '',
    tone: 'tendre',
  };
  const result = await requestStory(form, readingBudgets, new AbortController().signal);
  assert.deepEqual(
    [...seen.values()],
    messages.map((m) => m.text),
  );
  assert.equal(result.lecture.messages, messages.length);
  assert.ok(result.lecture.blocks > 1);
  assert.equal(result.refs.M1.text, messages[0].text);
});
