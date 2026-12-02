import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { key } from '../../dist/session.js';

const legacy = {
  story: {
    title: 'La dernière papillote',
    opening: 'Zoé compte les papillotes.',
    acts: [{ title: 'La boîte', body: 'La dernière a changé de main.', refs: ['M1'] }],
    cast: [{ person: 'P1', line: 'Elle reconnaît le papier doré.' }],
    lastLine: 'Le papier craque.',
  },
  names: { P1: 'Zoé' },
  refs: { M1: { label: 'Zoé', text: 'Je garde le papier doré.' } },
};
const nextStory = { ...legacy.story, title: 'Le couvert en trop' };

test('Un nouveau réveillon conserve les anciens rapports dans ce navigateur', { timeout: 90000 }, async (t) => {
  let origin = process.env.CLAUS_TEST_ORIGIN;
  if (!origin) {
    const server = spawn(process.execPath, [fileURLToPath(new URL('../../server.mjs', import.meta.url))], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    });
    t.after(() => server.kill());
    const [stdout] = await once(server.stdout, 'data');
    origin = stdout.toString().match(/http:\/\/localhost:\d+/)[0];
  }

  const profile = await mkdtemp(join(tmpdir(), 'claus-archives-'));
  const options = { channel: 'chrome', viewport: { width: 390, height: 844 } };
  let context = await chromium.launchPersistentContext(profile, options);
  t.after(async () => {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  });
  let calls = 0;
  async function openPage() {
    await context.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/info') return route.fulfill({ json: { processor: 'Test' } });
      if (path === '/api/story') {
        calls++;
        return route.fulfill({ json: { story: nextStory, refs: {} } });
      }
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: async (data) => { window.shared = data; } });
    });
    return page;
  }

  let page = await openPage();
  const titles = () => page.locator('.report-grid a strong').allTextContents();
  const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
  const library = () => page.getByRole('link', { name: 'Mes rapports' }).click();
  const card = (name) => page.getByRole('link').filter({ has: page.getByText(name, { exact: true }) });
  const start = () => page.getByRole('button', { name: 'Nouveau réveillon', exact: true }).click();
  const next = () => page.getByRole('button', { name: 'Continuer', exact: true }).click();

  await page.goto(origin);
  await library();
  await page.locator('.report-grid button').waitFor();
  assert.deepEqual(await titles(), []);

  // Simulate a tab that was opened before the library was introduced.
  const restoreLegacySession = ({ key, legacy }) => {
    sessionStorage.setItem(key, JSON.stringify({
      draft: { method: 'memory', guests: [], sources: [], memory: 'Un souvenir ancien.' },
      result: legacy, furthest: 5,
    }));
  };
  const secondTab = await context.newPage();
  await secondTab.goto(origin);
  for (const tab of [page, secondTab]) await tab.evaluate(restoreLegacySession, { key, legacy });
  await Promise.all([page.reload(), secondTab.reload()]);
  await secondTab.getByRole('link', { name: 'Mes rapports' }).click();
  await secondTab.getByRole('link', { name: new RegExp(legacy.story.title) }).waitFor();
  await secondTab.close();
  await card(legacy.story.title).waitFor();
  await page.reload();
  await card(legacy.story.title).click();
  await heading(legacy.story.title);
  const savedURL = page.url();
  await page.getByText('Ce qui a inspiré l’histoire', { exact: true }).click();
  assert.ok(await page.getByText(legacy.refs.M1.text, { exact: false }).isVisible());
  await page.goBack();
  await card(legacy.story.title).waitFor();
  assert.deepEqual(await titles(), [legacy.story.title]);

  await page.getByRole('button', { name: 'Noël 2026, accueil' }).click();
  await start();
  await page.locator('[data-act=method][data-id=memory]').click();
  const memory = page.locator('[data-field=memory]');
  assert.equal(await memory.inputValue(), '');
  await memory.fill('Le chien déplace toujours la chaise au dessert.');
  await page.getByRole('button', { name: 'Revenir à l’accueil' }).click();
  await start();
  await page.getByRole('button', { name: 'Garder mon brouillon' }).click();
  await library();
  await page.getByRole('button', { name: 'Reprendre mon brouillon' }).click();
  assert.match(await memory.inputValue(), /chaise/);
  await next();
  await page.locator('[data-guest=name]').fill('Camille');
  await next();
  await next();
  await page.getByRole('button', { name: 'Écrire mon réveillon' }).click();
  await heading(nextStory.title);
  assert.equal(calls, 1);

  await context.close();
  context = await chromium.launchPersistentContext(profile, options);
  page = await openPage();
  await page.goto(origin);
  await library();
  await card(nextStory.title).waitFor();
  assert.deepEqual(await titles(), [nextStory.title, legacy.story.title]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await card(legacy.story.title).click();
  assert.equal(page.url(), savedURL);
  await page.getByRole('button', { name: 'Partager', exact: true }).click();
  const shared = await page.evaluate(() => window.shared);
  assert.equal(shared.title, legacy.story.title);
  assert.ok(shared.text.includes('Zoé'));
  assert.ok(!shared.text.includes(legacy.refs.M1.text));

  await page.getByRole('button', { name: 'Supprimer ce rapport' }).click();
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await heading(legacy.story.title);
  await page.getByRole('button', { name: 'Supprimer ce rapport' }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await card(nextStory.title).waitFor();
  assert.deepEqual(await titles(), [nextStory.title]);
  await page.goto(savedURL);
  await page.getByText('Ce rapport est introuvable dans ce navigateur.').waitFor();
  assert.equal(calls, 1);
});
