const encoder = new TextEncoder();
const bytes = (value) => encoder.encode(JSON.stringify(value)).byteLength;
// Fragment a single unusually long message at Unicode character boundaries, keeping its source ID.
function* fragments(entry, budget) {
  if (bytes(entry) <= budget) {
    yield entry;
    return;
  }
  const overhead = bytes({ ...entry, texte: '' });
  const available = budget - overhead;
  if (available < 8) throw Error('Le budget du lecteur est trop petit pour les métadonnées.');
  let text = '',
    size = 0;
  for (const char of entry.texte) {
    const cost = bytes(char) - 2;
    if (size + cost > available) {
      yield { ...entry, texte: text };
      text = '';
      size = 0;
    }
    text += char;
    size += cost;
  }
  if (text) yield { ...entry, texte: text };
}
function* packs(entries, budget) {
  let group = [],
    size = 2;
  for (const entry of entries) {
    const length = bytes(entry) + 1;
    if (group.length && size + length > budget) {
      yield group;
      group = [];
      size = 2;
    }
    if (length + 2 > budget) throw Error('Un indice dépasse le budget de contexte du lecteur.');
    group.push(entry);
    size += length;
  }
  if (group.length) yield group;
}
export async function planReading(material, config, readBlock, forceRead = false) {
  const { extraits, ...frame } = material;
  const direct = { material, blocks: 0 };
  const readChat = extraits.length > 0 && (config.chatReader || forceRead);
  if (!readChat && bytes(material) <= config.writerBytes) return direct;
  if (!extraits.length || bytes({ ...frame, indices: [] }) + 1000 > config.writerBytes)
    throw Error(
      'Les fiches des convives dépassent la capacité du modèle de rédaction. Augmente son budget de contexte.',
    );
  const readerBudget = config.readerBytes - 32;
  function* allFragments() {
    for (const entry of extraits) yield* fragments(entry, readerBudget - 8);
  }
  let notes = [],
    blocks = 0;
  for (const group of packs(allFragments(), readerBudget)) {
    notes.push(...(await readBlock(group, false)));
    blocks++;
  }
  while (bytes({ ...frame, indices: notes }) > config.writerBytes) {
    const before = bytes(notes),
      next = [];
    for (const group of packs(notes, readerBudget)) next.push(...(await readBlock(group, true)));
    if (bytes(next) >= before)
      throw Error('Les fiches ne tiennent pas dans le modèle de rédaction. Augmente son budget.');
    notes = next;
  }
  // Give the writer at least one original line for voices missed by block selection.
  if (config.chatReader) {
    const represented = new Set(notes.map((note) => note.auteur));
    const samples = new Map();
    for (const entry of extraits) {
      if (represented.has(entry.auteur)) continue;
      const previous = samples.get(entry.auteur);
      if (!previous || Math.min(entry.texte.length, 100) > Math.min(previous.texte.length, 100))
        samples.set(entry.auteur, entry);
    }
    let remaining = config.writerBytes - bytes({ ...frame, indices: notes });
    for (const entry of samples.values()) {
      const sample = {
        id: entry.id, auteur: entry.auteur, citation: entry.texte.slice(0, 100).replace(/[\uD800-\uDBFF]$/u, ''),
        detail: 'Exemple isolé de la conversation.',
      };
      const size = bytes(sample) + 1;
      if (size <= remaining) {
        notes.push(sample);
        remaining -= size;
      }
    }
  }
  return { material: { ...frame, indices: notes }, blocks };
}
