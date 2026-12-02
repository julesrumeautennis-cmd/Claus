import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

test(
  'public origin and independent concurrent requests work through the hosted model adapter',
  { timeout: 15000 },
  async (t) => {
    const received = [];
    const provider = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString()),
        material = JSON.parse(body.messages[1].content);
      if (material.depart) {
        res.setHeader('Content-Type', 'application/json');
        return res.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ chute: 'Le minuteur a gagné.' }) } }],
          }),
        );
      }
      received.push(material.convives.map((g) => g.nom));
      const name = material.convives[0].nom;
      const content = JSON.stringify({
        title: 'Le Noël de ' + name,
        opening: 'Une porte s’ouvre.',
        cast: [{ person: 'P1', line: name + ' entre.' }],
        acts: Array.from({ length: 4 }, () => ({
          title: 'Une scène',
          body: 'Le four sonne.',
          refs: ['C1'],
        })),
        lastLine: 'Et si le vrai cadeau était ce repas ?',
      });
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
    provider.listen(0, '127.0.0.1');
    await once(provider, 'listening');
    t.after(() => provider.close());
    const proc = spawn(
      process.execPath,
      [fileURLToPath(new URL('../server.mjs', import.meta.url))],
      {
        env: {
          ...process.env,
          HOST: '127.0.0.1',
          PORT: '0',
          PUBLIC_ORIGIN: 'https://noel.example',
          MODEL_BASE_URL: 'http://127.0.0.1:' + provider.address().port + '/v1',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    t.after(() => proc.kill());
    const [out] = await once(proc.stdout, 'data');
    const url = out.toString().match(/http:\/\/localhost:\d+/)[0];
    const post = (name, origin) =>
      fetch(url + '/api/story', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          people: [{ name, trait: '' }],
          menu: 'Raclette',
          ritual: '',
          place: '',
          memory: '',
          tone: 'tendre',
          messages: [],
        }),
      });
    assert.equal((await post('Anna', 'https://autre.example')).status, 403);
    const results = await Promise.all(
      ['Anna', 'Jules'].map(async (name) => {
        const r = await post(name, 'https://noel.example');
        assert.equal(r.status, 200);
        return r.json();
      }),
    );
    assert.deepEqual(
      results.map((x) => x.story.title),
      ['Le Noël de Anna', 'Le Noël de Jules'],
    );
    assert.equal(results[0].story.lastLine, 'Le minuteur a gagné.');
    assert.deepEqual(received.sort(), [['Anna'], ['Jules']]);
  },
);
