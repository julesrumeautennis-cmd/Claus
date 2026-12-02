import { clean, uid, parseChat } from './engine.js';
export const blank = () => ({
  method: '',
  sources: [],
  guests: [],
  memory: '',
  menu: '',
  place: '',
  ritual: '',
  duo: '',
  tone: 'complice',
});
export const key = 'noel-2026-histoire-v2';
export const digest = async (text) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
export async function addChat(draft, raw, name, dateOrder = 'auto') {
  const parsed = parseChat(raw, dateOrder);
  if (!parsed.length)
    throw Error(
      'Aucun message reconnu. Colle une ligne par message, par exemple « Alex : Je prends les cartes ».',
    );
  const signature = 'v3:' + (await digest(JSON.stringify(parsed)));
  let existing = draft.sources.find((s) => s.signature === signature);
  if (!existing && draft.sources.some((s) => !s.messages && !s.signature.startsWith('v3:'))) {
    const previous = await digest(
      parsed.map((m) => JSON.stringify([m.person, m.date, clean(m.text)])).join('\n'),
    );
    existing = draft.sources.find((s) => !s.messages && s.signature === previous);
  }
  if (existing?.messages) throw Error('Cette conversation est déjà dans ton histoire.');
  if (!existing && draft.sources.length >= 6)
    throw Error('Tu peux réunir jusqu’à six discussions dans un récit.');
  const counts = new Map();
  for (const m of parsed) counts.set(m.person, (counts.get(m.person) || 0) + 1);
  const authors = [...counts].map(([raw, count]) => ({ raw, count }));
  if (authors.length > 180)
    throw Error(
      'Ce groupe est très grand. Choisis un extrait avec les personnes qui seront à table.',
    );
  const indexes = new Map(authors.map((a, i) => [a.raw, i]));
  const messages = parsed.map((m) => ({ a: indexes.get(m.person), date: m.date, text: m.text }));
  if (existing) {
    existing.signature = signature;
    existing.messages = messages;
    delete existing.selected;
    return existing;
  }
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
  const source = {
    id,
    name: name.trim().slice(0, 90) || 'Conversation',
    signature,
    count: parsed.length,
    authors,
    mapping,
    messages,
  };
  draft.sources.push(source);
  return source;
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
    messages = [];
  for (const s of draft.sources) {
    if (!s.messages)
      throw Error(
        'Retourne à la conversation et réimporte « ' + s.name + ' » pour lire le texte intégral.',
      );
    for (const m of s.messages) {
      const person = ids.get(s.mapping[m.a]);
      if (person === undefined) continue;
      messages.push({ person, text: m.text, source: s.name, date: m.date });
    }
  }
  return {
    people: active.map((g) => ({ name: g.name.trim(), trait: g.trait.trim() })),
    messages,
    duo: draft.duo?.trim() || '',
    tone: draft.tone,
    menu: draft.menu.trim(),
    place: draft.place.trim(),
    ritual: draft.ritual.trim(),
    memory: draft.memory.trim(),
  };
}
