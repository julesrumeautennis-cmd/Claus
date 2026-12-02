import { BudgetError } from '../lib/budget.mjs';
import { transcribeRequest } from '../lib/transcribe.mjs';
import { prepare, InputError, renderStory, writeStory } from '../lib/story.mjs';
import { readBlock } from '../lib/reading.mjs';
import { modelConfig } from '../lib/config.mjs';

const json = (status, data) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const isText = (s, max) => typeof s === 'string' && s.trim() && s.length <= max;
const isMessage = (id) => typeof id === 'string' && /^M[1-9]\d{0,9}$/.test(id);
const isNote = (n) => n && isMessage(n.id) && isText(n.detail, 300) && isText(n.citation, 140);
let active = 0;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const operation = url.searchParams.get('operation') || url.pathname.split('/').pop();
    const config = modelConfig();
    const readingBudgets = {
      chatReader: config.chatReader,
      writerBytes: Math.min(config.writerBytes, 1000000),
      readerBytes: Math.min(config.readerBytes, 500000),
    };
    if (operation === 'info' && request.method === 'GET')
      return json(200, { processor: config.processor, readingBudgets });
    if (!['story', 'read', 'compose', 'transcribe'].includes(operation))
      return json(404, { error: 'Page introuvable.' });
    if (request.method !== 'POST')
      return json(405, { error: 'Utilise le formulaire pour créer un récit.' });
    const origins = [
      process.env.PUBLIC_ORIGIN,
      process.env.PUBLIC_ALIAS_ORIGIN,
      ...[process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
        .filter(Boolean)
        .map((host) => 'https://' + host),
    ];
    if (
      !request.headers.get('Origin') ||
      !origins.includes(request.headers.get('Origin')) ||
      (operation !== 'transcribe' &&
        !request.headers.get('Content-Type')?.startsWith('application/json'))
    )
      return json(403, { error: 'Origine de la demande invalide.' });
    if (active >= Number(process.env.MAX_STORIES || 3))
      return json(429, {
        error: 'Claus écrit déjà plusieurs histoires. Réessaie dans un instant.',
      });
    active++;
    try {
      if (operation === 'transcribe') return await transcribeRequest(request, config);
      const body = await request.json().catch(() => {
        throw new InputError('Questionnaire illisible.');
      });
      if (!body || typeof body !== 'object') throw new InputError('Formulaire illisible.');
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(290000)]);
      if (operation === 'story')
        return json(200, await writeStory(prepare(body), signal, config, true));
      if (operation === 'read') {
        const { group, reducing } = body;
        if (
          !Array.isArray(group) ||
          !group.length ||
          typeof reducing !== 'boolean' ||
          Buffer.byteLength(JSON.stringify(group)) > readingBudgets.readerBytes ||
          !group.every((e) =>
            reducing
              ? isNote(e)
              : e &&
                isMessage(e.id) &&
                isText(e.auteur, 60) &&
                isText(e.source, 90) &&
                typeof e.texte === 'string' &&
                e.texte.length,
          )
        )
          throw new InputError('Bloc de lecture invalide.');
        return json(200, { indices: await readBlock(group, reducing, config, signal) });
      }
      const { form, notes, count, blocks } = body;
      if (
        !Array.isArray(notes) ||
        !notes.length ||
        !notes.every(isNote) ||
        !Number.isSafeInteger(count) ||
        count < 1 ||
        !Number.isSafeInteger(blocks) ||
        blocks < 1
      )
        throw new InputError('Fiches de lecture incomplètes.');
      const { material, refs } = prepare({ ...form, messages: [] }, { allowEmpty: true });
      delete material.extraits;
      material.indices = notes;
      if (Buffer.byteLength(JSON.stringify(material)) > readingBudgets.writerBytes)
        throw new InputError('Fiches de lecture trop longues.');
      for (const n of notes) refs[n.id] = { label: 'Conversation', text: n.citation };
      return json(200, await renderStory(material, refs, count, blocks, signal, config));
    } catch (error) {
      if (error instanceof BudgetError)
        return json(402, { error: error.message, code: 'budget_' + error.kind });
      if (error instanceof InputError) return json(400, { error: error.message });
      return json(503, {
        error:
          error instanceof SyntaxError
            ? 'Le modèle a rendu une réponse incomplète. Réessaie.'
            : error.message,
      });
    } finally {
      active--;
    }
  },
};
