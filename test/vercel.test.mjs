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

test('OpenRouter reads even a short chat with Flash-Lite, reuses its notes and writes only with Claude', async (t) => {
  const origin = 'https://claus.example';
  const base = 'https://openrouter.ai/api/v1';
  const reader = 'google/gemini-2.5-flash-lite';
  const writer = 'anthropic/claude-sonnet-5.5';
  for (const [key, value] of Object.entries({
    PUBLIC_ORIGIN: origin,
    MODEL_BASE_URL: base,
    OPENROUTER_API_KEY: 'test',
    READING_MODEL: reader,
    MODEL_NAME: writer,
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() =>
      previous === undefined ? delete process.env[key] : (process.env[key] = previous),
    );
  }
  const info = await api.fetch(new Request(origin + '/api/info'));
  const { readingBudgets } = await info.json();
  assert.equal(readingBudgets.chatReader, reader);
  const calls = [];
  const form = {
    people: [{ name: 'Jo', trait: 'À cheval sur la cuisson.' }],
    menu: 'Tarte',
    place: '',
    memory: '',
    ritual: '',
    tone: 'tendre',
    messages: [
      {
        source: 'Famille',
        person: 0,
        date: '2026-12-01',
        text: 'Je prends le four.',
      },
    ],
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('/api/'))
      return api.fetch(
        new Request(origin + url, {
          ...options,
          headers: { ...options.headers, Origin: origin },
        }),
      );
    assert.equal(url, base + '/chat/completions');
    const prompt = JSON.parse(options.body);
    const data = JSON.parse(prompt.messages[1].content);
    calls.push(prompt.model);
    let answer;
    if (prompt.model === reader && data.texte) {
      answer = { corrections: [] };
    } else if (prompt.model === reader && data.indices) {
      answer = Object.fromEntries(
        ['questionDuSoir', 'initiative', 'malentendu', 'retournement', 'consequence'].map((k) => [k, 'Intrigue fictive.']),
      );
    } else if (prompt.model === reader) {
      assert.deepEqual(data.auteurs, ['Jo']);
      assert.deepEqual(data.conversations, ['Famille']);
      assert.deepEqual(data.messages, [['M1', 0, 0, '2026-12-01', form.messages[0].text]]);
      answer = {
        indices: [
          {
            id: 'M1',
            citation: form.messages[0].text,
            detail: 'Jo se propose.',
            geste: 'Transforme une discussion en action quand la décision tarde.',
          },
        ],
      };
    } else {
      assert.equal(prompt.model, writer);
      if (form.messages.length) {
        assert.equal(data.extraits, undefined);
        assert.equal(data.indices[0].auteur, 'Jo');
        assert.match(data.indices[0].detail, /discussion en action/);
        assert.equal(data.indices[0].citation, undefined);
        assert.equal(data.synopsisDeFiction.consequence, 'Intrigue fictive.');
      }
      answer = {
        title: 'Jo et la tarte',
        opening: 'Ça sonne.',
        cast: [{ person: 'P1', line: 'Jo coupe.', observation: 'Jo se propose.', refs: ['C1', 'M1', 'M99'] }],
        acts: Array.from({ length: 4 }, () => ({
          title: 'Four',
          body: 'Ça chauffe.',
          refs: form.messages.length ? ['M1', 'M1', 'M999', 'C1', 'P1', 'C2'] : ['C1'],
        })),
        lastLine: 'Le gant reste au four.',
      };
    }
    return Response.json({
      choices: [{ message: { content: JSON.stringify(answer) } }],
    });
  });
  const cache = new Map();
  const run = (budgets = readingBudgets) =>
    requestStory(form, budgets, AbortSignal.timeout(1000), () => {}, cache);
  const first = await run();
  assert.equal(first.lecture.reader, reader);
  assert.deepEqual(first.story.cast[0].refs, ['M1']);
  assert.deepEqual(first.story.acts[0].refs, ['M1', 'C1', 'P1']);
  form.tone = 'piquant';
  await run();
  form.messages[0].text = 'Je prends le plat cette fois.';
  assert.equal((await run()).refs.M1.text, form.messages[0].text);
  // The unsplit /api/story route applies the same reading policy independently.
  await run(null);
  form.messages = [];
  const onlyMemory = await run();
  assert.equal(onlyMemory.lecture.reader, null);
  assert.equal(onlyMemory.story.cast[0].observation, '');
  assert.deepEqual(calls, [reader, reader, writer, reader, reader, writer, reader, reader, reader, writer, reader, reader, reader, writer, reader, writer]);
});
