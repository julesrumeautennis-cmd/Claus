export const clean = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
export const uid = () => crypto.randomUUID();
export const plural = (n, word, end = 's') => n + ' ' + word + (n > 1 ? end : '');
const invisible = /[\u200e\u200f\ufeff\u202a-\u202e\u2066-\u2069]/g;
const stamp =
  /^\[?(\d{1,4})[.\/-](\d{1,2})[.\/-](\d{2,4})(?:,?\s+(?:à\s+)?|,)(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?(.*)$/i;
const media =
  /^(?:[<\[]?(?:m[eé]dia (?:omis|non inclus)|(?:image|vid[eé]o|audio|sticker|document|gif|media) omitted|m[eé]dias? omis|ce message a [eé]t[eé] supprim[eé]|this message was deleted)[>\]]?|.*\((?:fichier joint|file attached)\))\s*$/i;
export function parseChat(raw, order = 'dmy') {
  const lines = String(raw).replace(invisible, '').replace(/\r\n?/g, '\n').split('\n');
  const timed = lines.some((line) => stamp.test(line.trim()));
  const output = [];
  let active = null;
  for (const line of lines) {
    const hit = timed && line.trim().match(stamp);
    if (timed && !hit) {
      if (active && line.trim()) active.text += '\n' + line.trim();
      continue;
    }
    let tail = line.trim(),
      date = '';
    if (hit) {
      let [, a, b, c, h, min, period, body] = hit;
      let year, month, day;
      if (a.length === 4) [year, month, day] = [a, b, c];
      else [year, month, day] = [c, order === 'mdy' ? a : b, order === 'mdy' ? b : a];
      if (year.length === 2) year = '20' + year;
      let hour = Number(h);
      if (period) hour = (hour % 12) + (/p/i.test(period) ? 12 : 0);
      const dt = new Date(Date.UTC(+year, +month - 1, +day));
      if (dt.getUTCMonth() !== +month - 1 || dt.getUTCDate() !== +day || hour > 23 || +min > 59)
        throw new Error('Date illisible. Vérifiez l’ordre du jour et du mois.');
      date =
        year +
        '-' +
        month.padStart(2, '0') +
        '-' +
        day.padStart(2, '0') +
        ' ' +
        String(hour).padStart(2, '0') +
        ':' +
        min;
      tail = body;
    }
    const pair = tail.match(/^([^:\n]{1,100}):\s+(.+)$/);
    if (!pair) {
      if (!timed && active && tail) active.text += '\n' + tail;
      else active = null;
      continue;
    }
    const [, person, text] = pair;
    if (
      media.test(text) ||
      /\.(?:jpg|jpeg|webp|mp4|opus)\s*\((?:fichier joint|file attached)\)/i.test(text)
    ) {
      active = null;
      continue;
    }
    active = { person: person.trim(), date, text: text.trim() };
    output.push(active);
  }
  return output;
}
export const fingerprint = (m) => JSON.stringify([m.person, m.date, clean(m.text)]);
export const sourceLabel = (s) =>
  ({ group: 'Groupe', duo: 'Discussion privée', note: 'Souvenir' })[s.kind] || 'Conversation';
export function allMessages(meal) {
  const seen = new Set(),
    result = [];
  const guests = new Set(meal.guests.map((g) => g.id));
  for (const source of meal.sources)
    for (const msg of source.messages) {
      if (!guests.has(msg.person)) continue;
      const key = fingerprint(msg);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({
        ...msg,
        source: source.id,
        kind: source.kind,
        thread: source.thread || source.id,
        by: source.by,
      });
    }
  return result;
}

const topics = [
  {
    id: 'buche',
    label: 'Tradition',
    art: 'cake',
    re: /\b(buche[s]?|dessert[s]?|tiramisu|patisserie[s]?)\b/,
    title: 'Le débat du dessert',
    subject: 'le dessert',
    scene: 'Le dessert pourrait avoir droit à sa propre discussion avant même la première bouchée.',
    question: 'Quelle recette mérite une place à table cette année ?',
  },
  {
    id: 'jeux',
    label: 'Après le repas',
    art: 'cards',
    re: /\b(belote|tarot|uno|monopoly|scrabble|poker|jeux? de (?:societe|cartes)|jeux de plateau)\b/,
    title: 'Une partie de plus ?',
    subject: 'les jeux de table',
    scene: 'Une fois les assiettes débarrassées, quelqu’un pourrait bien ressortir le jeu.',
    question: 'Qui apporte le jeu, et qui se souvient encore des règles ?',
  },
  {
    id: 'photo',
    label: 'Rituel de famille',
    art: 'camera',
    re: /\b(photo[s]?|trepied|selfie[s]?|appareil photo)\b/,
    title: 'Tout le monde sur la photo',
    subject: 'la photo de famille',
    scene: 'Entre deux plats, la tablée pourrait se retrouver le temps d’une photo.',
    question: 'À quel moment aura-t-on tout le monde dans le cadre ?',
  },
  {
    id: 'musique',
    label: 'Ambiance',
    art: 'music',
    re: /\b(playlist|karaoke|chanson[s]?|musique|chanter|chorale)\b/,
    title: 'Qui choisit la musique ?',
    subject: 'la musique',
    scene: 'Le choix de la prochaine chanson pourrait devenir une affaire de famille.',
    question: 'Quelle chanson mettrait tout le monde d’accord ?',
  },
  {
    id: 'cadeau',
    label: 'Sous le sapin',
    art: 'gift',
    re: /\b(cadeau[x]?|secret santa|papier cadeau|paquet[s]?)\b/,
    title: 'Le moment des cadeaux',
    subject: 'les cadeaux',
    scene: 'La distribution des paquets pourrait devenir une petite scène à elle seule.',
    question: 'Comment aimeriez-vous distribuer les paquets ?',
  },
  {
    id: 'menu',
    label: 'À table',
    art: 'food',
    re: /\b(dinde|chapon|huitre[s]?|raclette|foie gras|gratin|menu|plat principal|vegetarien\w*|saumon)\b/,
    title: 'Le menu entre en scène',
    subject: 'le menu',
    scene: 'Le choix du plat pourrait relancer la conversation au moment de passer à table.',
    question: 'Quel plat aimeriez-vous retrouver cette année ?',
  },
  {
    id: 'sport',
    label: 'À l’apéritif',
    art: 'ball',
    re: /\b(match|football|rugby|championnat|foot|psg)\b/,
    title: 'Le match s’invite à table',
    subject: 'le sport',
    scene: 'Une remarque sur le dernier match pourrait lancer la discussion à l’apéritif.',
    question: 'Quel souvenir de match raconteriez-vous en premier ?',
  },
  {
    id: 'voyage',
    label: 'Retrouvailles',
    art: 'travel',
    re: /\b(vacances|voyage[s]?|road trip|sejour)\b/,
    title: 'Les vacances dans la conversation',
    subject: 'les voyages',
    scene: 'Les récits de vacances pourraient circuler avec le pain.',
    question: 'Quel souvenir de voyage vaut la peine d’être raconté ?',
  },
  {
    id: 'arrivee',
    label: 'Avant le repas',
    art: 'clock',
    re: /\b(retard|covoiturage|gare|train|parking|arrivee)\b/,
    title: 'Le ballet des arrivées',
    subject: 'les arrivées',
    scene: 'L’organisation des trajets pourrait occuper le groupe avant le premier toast.',
    question: 'Qui peut donner un coup de main pour les arrivées ?',
  },
  {
    id: 'souvenir',
    label: 'Souvenirs',
    art: 'book',
    re: /\b(souviens|souvenez|rappelle|souvenir[s]?|autrefois|quand on etait)\b/,
    title: 'Tu te souviens de ce Noël ?',
    subject: 'les souvenirs de famille',
    scene: 'Une anecdote pourrait en réveiller une autre autour de la table.',
    question: 'Quel détail chacun a-t-il retenu de ce repas ?',
  },
];

export function analyze(meal) {
  const data = allMessages(meal);
  const guestNames = new Map(meal.guests.map((g) => [g.id, g.name]));
  const results = [];
  for (const topic of topics) {
    const evidence = data.filter((m) => topic.re.test(clean(m.text)));
    if (!evidence.length) continue;
    const people = [...new Set(evidence.map((m) => m.person))];
    const contexts = new Set(evidence.map((m) => m.thread)).size;
    const days = new Set(evidence.map((m) => m.date.slice(0, 10)).filter(Boolean)).size;
    const disputed = evidence.some((m) =>
      /\b(pas de|pas envie|jamais de|annul\w*|sans|evit\w*|detest\w*|oublie[rz]? (?:la|le|les))\b/.test(
        clean(m.text),
      ),
    );
    const level =
      people.length > 1 && contexts > 1 && evidence.length > 2
        ? 'Indices croisés'
        : people.length > 1 || days > 1
          ? 'Sujet récurrent'
          : 'Piste isolée';
    const names = people
      .slice(0, 2)
      .map((id) => guestNames.get(id))
      .join(' et ');
    let scene = topic.scene,
      title = topic.title;
    if (topic.id === 'buche' && evidence.some((m) => /\bbuche[s]?\b/.test(clean(m.text)))) {
      title = 'La bûche entre en scène';
      const butter = evidence.find((m) => /beurre/.test(clean(m.text))),
        lemon = evidence.find((m) => /citron/.test(clean(m.text)));
      if (butter && lemon && butter.person !== lemon.person) {
        title = 'La bûche fait débat';
        scene =
          'Au beurre ou au citron ? ' +
          guestNames.get(butter.person) +
          ' et ' +
          guestNames.get(lemon.person) +
          ' pourraient rouvrir la discussion au dessert.';
      }
    }
    if (topic.id === 'jeux' && evidence.some((m) => /belote/.test(clean(m.text)))) {
      title = 'La belote après le repas';
      const rematch = evidence.filter(
        (m) => /revanche/.test(clean(m.text)) && /belote/.test(clean(m.text)),
      );
      if (rematch.length) {
        title = 'La revanche à la belote';
        const players = [...new Set(rematch.map((m) => guestNames.get(m.person)))].slice(0, 2);
        scene =
          players.join(' et ') +
          (players.length === 1 ? ' pourrait' : ' pourraient') +
          ' ressortir les cartes pour la revanche une fois la table débarrassée.';
      }
    }
    if (
      topic.id === 'photo' &&
      evidence.some((m) => /trepied/.test(clean(m.text))) &&
      evidence.some((m) => /avant de servir/.test(clean(m.text)))
    ) {
      const photoHost = evidence.find((m) => /avant de servir/.test(clean(m.text)));
      scene =
        guestNames.get(photoHost.person) +
        ' pourrait réunir la tablée avant de servir. Le trépied figure déjà dans les préparatifs.';
    }
    if (level === 'Piste isolée')
      scene =
        'Une seule voix évoque ' +
        topic.subject +
        '. Un souvenir à vérifier auprès du reste de la table.';
    if (disputed)
      scene =
        'Les messages évoquent aussi des réserves. Le sujet pourrait revenir pour décider de la suite.';
    results.push({
      ...topic,
      title,
      scene,
      attribution:
        names + ' ' + (people.length === 1 ? 'évoque' : 'évoquent') + ' ' + topic.subject + '.',
      people,
      contexts,
      days,
      evidence,
      level,
      disputed,
      score:
        Math.min(3, contexts) * 4 +
        Math.min(3, people.length) * 2 +
        Math.min(3, days) +
        Math.min(5, evidence.length) / 10,
    });
  }
  // Recurring concrete subjects can surface even when they are absent from the Christmas themes.
  const used = new Set(results.flatMap((r) => r.evidence));
  const free = new Map();
  const generic =
    /^(?:famill|repas|annee|soiree|jour|table|prochain|dernier|premier|petit|grand|meme|autre|bonn|seul|personne|monde|truc|chose|fois|temps|moment|message|groupe|idee|place|maison|enfant|question|suite|coup|heure|reste|tour|part|envie|chance|amis?|date|semain|mois|soir|matin|midi|apres|avant|sujet|retour|debut|fin|propos|plupart|beau|nouve)/;
  for (const m of data) {
    if (used.has(m)) continue;
    const seen = new Set();
    for (const occurrence of m.text.matchAll(
      /(?:^|[^\p{L}])((?:le|la|les|mon|ma|notre|votre|ton|ta|du|une?)\s+([\p{L}][\p{L}-]{3,}))/giu,
    )) {
      const word = clean(occurrence[2]).replace(/s$/, '');
      if (seen.has(word) || generic.test(word)) continue;
      seen.add(word);
      if (!free.has(word))
        free.set(word, { phrase: occurrence[2].toLocaleLowerCase('fr'), evidence: [] });
      free.get(word).evidence.push(m);
    }
  }
  const ranked = [...free.entries()].sort((a, b) => b[1].evidence.length - a[1].evidence.length);
  for (const [word, { phrase, evidence }] of ranked) {
    if (results.filter((r) => r.id.startsWith('libre-')).length >= 3) break;
    const people = [...new Set(evidence.map((m) => m.person))],
      contexts = new Set(evidence.map((m) => m.thread)).size;
    const days = new Set(evidence.map((m) => m.date.slice(0, 10)).filter(Boolean)).size;
    if (
      evidence.length < 2 ||
      (people.length < 2 && days < 2) ||
      evidence.every((m) => used.has(m))
    )
      continue;
    const names = people
      .slice(0, 2)
      .map((id) => guestNames.get(id))
      .join(' et ');
    const attribution =
      names +
      (people.length === 1 ? ' reprend' : ' reprennent') +
      ' le mot « ' +
      phrase +
      ' » dans les échanges.';
    results.push({
      id: 'libre-' + word,
      art: 'chat',
      label: 'Dans vos mots',
      title: 'Et si on reparlait de « ' + phrase + ' » ?',
      scene: attribution + ' Le sujet pourrait revenir au repas.',
      attribution,
      question: 'Quel souvenir associez-vous à ce sujet ?',
      people,
      contexts,
      days,
      evidence,
      level: contexts > 1 && people.length > 1 ? 'Indices croisés' : 'Sujet récurrent',
      score: Math.min(3, contexts) * 3 + Math.min(3, people.length),
    });
    evidence.forEach((m) => used.add(m));
  }
  return results.sort((a, b) => b.score - a.score);
}

export function directPairs(meal) {
  const threads = new Map(),
    pairs = new Map();
  for (const s of meal.sources.filter((s) => s.kind === 'duo')) {
    const thread = s.thread || s.id;
    if (!threads.has(thread)) threads.set(thread, new Set());
    for (const m of s.messages) threads.get(thread).add(m.person);
  }
  for (const members of threads.values()) {
    if (members.size !== 2) continue;
    const ids = [...members].sort();
    pairs.set(JSON.stringify(ids), ids);
  }
  return [...pairs.values()];
}
