import { digest } from './session.js';
import { prepare } from './story-input.js';
import { planReading } from './read-plan.js';

export async function requestStory(input, budgets, signal, onProgress = () => {}, notesCache) {
  async function post(operation, body) {
    const response = await fetch('/api/' + operation, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) {
      const message = await response.json().catch(() => ({}));
      const error = Error(
        message.error || 'Claus n’a pas terminé la lecture. Tes réponses sont conservées.',
      );
      error.code = message.code;
      throw error;
    }
    return response.json();
  }
  onProgress(
    input.messages.length
      ? 'Claus lit les échanges et repère les échanges entre les invités.'
      : 'Claus écrit à partir de tes souvenirs et des portraits.',
  );
  if (!budgets) return post('story', input);
  const { material, refs } = prepare(input);
  let blocks = 0;
  const read = async (group, reducing) => {
    onProgress(
      reducing
        ? 'Claus rassemble les indices du repas.'
        : 'Lecture du bloc ' + (blocks + 1) + ' de la conversation…',
    );
    const cacheKey =
      notesCache && budgets.chatReader
        ? await digest(JSON.stringify([budgets.chatReader, reducing, group]))
        : null;
    signal.throwIfAborted();
    let notes = cacheKey && notesCache.get(cacheKey);
    if (!notes) {
      const answer = await post('read', { group, reducing });
      notes = answer.indices;
      signal.throwIfAborted();
      if (cacheKey) notesCache.set(cacheKey, notes);
    }
    if (!reducing) blocks++;
    return notes;
  };
  let reading = await planReading(material, budgets, read);
  if (!reading.blocks) {
    try {
      return await post('story', input);
    } catch (error) {
      if (
        !input.messages.length ||
        !(
          error.code === 'budget_size' ||
          (error.code === 'budget_balance' && input.messages.length >= 1000)
        )
      )
        throw error;
      reading = await planReading(
        material,
        { ...budgets, readerBytes: Math.min(48000, budgets.readerBytes) },
        read,
        true,
      );
    }
  }
  onProgress(
    blocks + (blocks === 1 ? ' bloc lu' : ' blocs lus') + ' · Claus imagine comment le repas va basculer.',
  );
  const { messages, ...form } = input;
  const result = await post('compose', {
    form,
    notes: reading.material.indices,
    count: messages.length,
    blocks: reading.blocks,
  });
  for (const id of Object.keys(result.refs)) result.refs[id] = refs[id];
  return result;
}
