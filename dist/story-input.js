export class InputError extends Error {}
const string = (v, limit, required = true) => {
  if (typeof v !== 'string' || v.length > limit || (required && !v.trim()))
    throw new InputError('Une information est manquante ou trop longue. Reviens au questionnaire.');
  return v.trim();
};
export function prepare(data, { allowEmpty = false } = {}) {
  if (
    !data ||
    !Array.isArray(data.people) ||
    !data.people.length ||
    data.people.length > 16 ||
    !Array.isArray(data.messages)
  )
    throw new InputError('Vérifie la liste des invités et la conversation.');
  if (
    data.people.some((g) => !g || typeof g !== 'object') ||
    data.messages.some((m) => !m || typeof m !== 'object')
  )
    throw new InputError('Format du questionnaire invalide.');
  const people = data.people.map((g, i) => ({
    id: 'P' + (i + 1),
    nom: string(g.name, 60),
    habitude: string(g.trait, 900, false),
  }));
  if (new Set(people.map((g) => g.nom.toLocaleLowerCase('fr'))).size !== people.length)
    throw new InputError('Donne un prénom ou un surnom distinct à chaque invité.');
  const refs = Object.fromEntries(
    people.map((g) => [g.id, { label: g.nom, text: g.habitude || 'Invité à table.' }]),
  );
  const hints = [];
  for (const [key, label, id] of [
    ['menu', 'Menu prévu', 'C1'],
    ['place', 'Lieu du repas', 'C2'],
    ['ritual', 'Habitude familiale', 'C3'],
    ['memory', 'Souvenir raconté', 'C4'],
    ['duo', 'Dynamique entre invités', 'C5'],
  ]) {
    const value = string(
      key === 'duo' ? (data.duo ?? '') : data[key],
      key === 'memory' ? 1100 : 350,
      false,
    );
    if (value) {
      refs[id] = { label, text: value };
      hints.push({ id, detail: label, texte: value });
    }
  }
  if (!['complice', 'piquant', 'tendre'].includes(data.tone))
    throw new InputError('Choisis le ton du récit.');
  const excerpts = data.messages.map((m, i) => {
    if (!Number.isInteger(m.person) || !people[m.person])
      throw new InputError('Un auteur du chat manque parmi les convives.');
    const name = people[m.person].nom,
      src = string(m.source, 90),
      text = string(m.text, 12 * 1024 * 1024),
      date = string(m.date ?? '', 40, false);
    const id = 'M' + (i + 1);
    refs[id] = { label: name + ' · ' + src, text };
    return { id, auteur: name, source: src, date, texte: text };
  });
  if (!allowEmpty && !excerpts.length && !hints.length && !people.some((g) => g.habitude))
    throw new InputError(
      'Ajoute un détail du repas, une habitude ou un souvenir pour personnaliser le récit.',
    );
  return {
    material: { ton: data.tone, convives: people, contexte: hints, extraits: excerpts },
    refs,
  };
}
