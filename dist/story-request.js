import { prepare } from './story-input.js';
import { planReading } from './read-plan.js';

export async function requestStory(input, budgets, signal) {
  async function post(operation, body) {
    const response = await fetch('/api/' + operation, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) {
      const message = await response.json().catch(() => ({}));
      throw Error(
        message.error || 'Claus n’a pas terminé la lecture. Tes réponses sont conservées.',
      );
    }
    return response.json();
  }
  if (!budgets) return post('story', input);
  const { material, refs } = prepare(input);
  const reading = await planReading(material, budgets, async (group, reducing) => {
    const answer = await post('read', { group, reducing });
    return answer.indices;
  });
  if (!reading.blocks) return post('story', input);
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
