import { clean, uid, parseChat } from './engine.js';
export const blank = () => ({
  method: '',
  sources: [],
  guests: [],
  memory: '',
  menu: '',
  place: '',
  ritual: '',
  tone: 'complice',
});
export const key = 'noel-2026-histoire-v2';
export const digest = async (text) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
const norm = (m) => JSON.stringify([m.person, m.date, clean(m.text)]);
// Spread the window through the discussion and retain voices that write less often.
export function selectMessages(messages, limit, group = (m) => m.person) {
  if (messages.length <= limit) return messages;
  const buckets = new Map();
  for (let i = 0; i < messages.length; i++) {
    const g = group(messages[i]);
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g).push(i);
  }
  const selected = new Set();
  const pick = (lo, hi, indexes) => {
    let best = indexes[lo],
      score = -1;
    for (let k = lo; k < hi; k++) {
      const i = indexes[k],
        s = messages[i].text,
        weight = Math.min(s.length, 155) + (s.match(/\p{L}{5,}/gu) || []).slice(0, 8).length * 5;
      if (weight > score) {
        score = weight;
        best = i;
      }
    }
    return best;
  };
  const entries = [...buckets.values()].sort((a, b) => a.length - b.length);
  let budget = limit;
  for (let j = 0; j < entries.length && budget; j++) {
    const indexes = entries[j],
      slots = Math.min(indexes.length, Math.max(1, Math.floor(budget / (entries.length - j))));
    for (let k = 0; k < slots; k++)
      selected.add(
        pick(
          Math.floor((k * indexes.length) / slots),
          Math.floor(((k + 1) * indexes.length) / slots),
          indexes,
        ),
      );
    budget -= slots;
  }
  return [...selected].sort((a, b) => a - b).map((i) => messages[i]);
}
export async function addChat(draft, raw, name, dateOrder = 'auto') {
  if (draft.sources.length >= 6)
    throw Error('Tu peux réunir jusqu’à six discussions dans un récit.');
  const parsed = parseChat(raw, dateOrder);
  if (!parsed.length)
    throw Error(
      'Aucun message reconnu. Colle une ligne par message, par exemple « Alex : Je prends les cartes ».',
    );
  const signature = await digest(parsed.map(norm).join('\n'));
  if (draft.sources.some((s) => s.signature === signature))
    throw Error('Cette conversation est déjà dans ton histoire.');
  const counts = new Map();
  for (const m of parsed) counts.set(m.person, (counts.get(m.person) || 0) + 1);
  const authors = [...counts].map(([raw, count]) => ({ raw, count }));
  if (authors.length > 180)
    throw Error(
      'Ce groupe est très grand. Choisis un extrait avec les personnes qui seront à table.',
    );
  const id = uid(),
    mapping = {};
  for (const [i, author] of authors.entries()) {
    let g = draft.guests.find((g) => clean(g.name) === clean(author.raw));
    if (!g) {
      g = {
        id: uid(),
        name: author.raw.slice(0, 60),
        trait: '',
        included: draft.guests.filter((x) => x.included).length < 16,
        manual: false,
      };
      draft.guests.push(g);
    }
    mapping[i] = g.id;
  }
  const indexes = new Map(authors.map((a, i) => [a.raw, i]));
  const selected = selectMessages(parsed, 220).map((m) => ({
    a: indexes.get(m.person),
    date: m.date,
    text: m.text.slice(0, 300),
  }));
  draft.sources.push({
    id,
    name: name.trim().slice(0, 90) || 'Conversation',
    signature,
    count: parsed.length,
    authors,
    mapping,
    selected,
  });
}
export function removeSource(draft, id) {
  draft.sources = draft.sources.filter((s) => s.id !== id);
  const used = new Set(draft.sources.flatMap((s) => Object.values(s.mapping)));
  draft.guests = draft.guests.filter((g) => g.manual || used.has(g.id));
}
export function payload(draft) {
  const active = draft.guests.filter((g) => g.included);
  if (!active.length || active.length > 16)
    throw Error('Garde entre un et seize invités pour le récit.');
  if (active.some((g) => !g.name.trim())) throw Error('Donne un prénom à chaque invité à table.');
  if (new Set(active.map((g) => clean(g.name))).size !== active.length)
    throw Error(
      'Deux invités portent le même nom. Ajoute un surnom, ou associe leurs messages à une seule fiche.',
    );
  const ids = new Map(active.map((g, i) => [g.id, i])),
    seen = new Set(),
    messages = [];
  for (const s of draft.sources) {
    for (const m of s.selected) {
      const person = ids.get(s.mapping[m.a]);
      if (person === undefined) continue;
      const fingerprint = JSON.stringify([person, m.date, clean(m.text)]);
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      messages.push({ person, text: m.text, source: s.name });
    }
  }
  return {
    people: active.map((g) => ({ name: g.name.trim(), trait: g.trait.trim() })),
    messages: selectMessages(messages, 56, (m) => JSON.stringify([m.source, m.person])),
    tone: draft.tone,
    menu: draft.menu.trim(),
    place: draft.place.trim(),
    ritual: draft.ritual.trim(),
    memory: draft.memory.trim(),
  };
}
