import { deleteReport, getReport, listReports, saveReport } from './report-library.js';
import { guestDictation } from './dictation.js';
import { animateDinner } from './dinner.js';
import { requestStory } from './story-request.js';
import { saveArchive, restoreArchive, discardArchive, pruneArchives } from './archives.js';
import { icon } from './icons.js';
import { readExport } from './import.js';
import { blank, key, addChat, removeSource, payload } from './session.js';
import { landing, brand, santa, chatLogo, libraryLink } from './landing.js';
import { ChatDateError, uid } from './engine.js';

const root = document.querySelector('#root'),
  dialog = document.querySelector('#dialog');
const h = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const traitLimit = 900;
let stopWriting = () => {};
const voice = guestDictation(root, (id, text) => {
  const guest = draft.guests.find((g) => g.id === id && g.included);
  const field = [...root.querySelectorAll('[data-guest=trait]')].find(
    (field) => field.dataset.id === id,
  );
  if (!guest || !field) return;
  guest.trait = [field.value.trim(), text.trim()].filter(Boolean).join(' ');
  field.value = guest.trait;
  persist();
  if (guest.trait.length > traitLimit)
    throw Error('Ton vocal a été ajouté. Raccourcis le portrait à 900 caractères pour continuer.');
});
const asset = (name, size = 20) => icon(name, size);
const stages = ['Point de départ', 'La conversation', 'Les invités', 'Le repas', 'Le ton'];
const tones = [
  ['complice', '😉', 'Complice', 'Le cousin à qui tu glisses tes commentaires à mi-voix.', 'mint'],
  ['piquant', '🌶️', 'Bien piquant', 'Les petites manies de chacun passent sur le gril.', 'peach'],
  ['tendre', '🫶', 'Tendre', 'Les gestes discrets et les détails qui font votre Noël.', 'pink'],
];
let draft = blank(),
  result = null,
  step = 0,
  furthest = 1,
  task = null,
  busy = false,
  retryFiles = [],
  scratch = '',
  catalog = null,
  seq = 0;
let readingBudgets;
let libraryCards = [], archivedReport = null, libraryStatus = '', routeVersion = 0;
const archiveFailure = 'Le navigateur n’a pas pu archiver ce rapport. Ton récit reste dans cet onglet.';
const readingNotes = new Map();
let processor = 'serveur de cette application',
  toastTimer;
try {
  const previous = JSON.parse(sessionStorage.getItem(key) || 'null');
  if (previous?.draft) {
    draft = { ...blank(), ...previous.draft };
    await Promise.all(
      draft.sources.filter((s) => s.archived).map((s) => restoreArchive(s).catch(() => {})),
    );
    result = previous.result;
    furthest = previous.furthest || 1;
  }
} catch {}
if (result && !result.archived) {
  await archiveCurrent().catch(() => toast(archiveFailure));
}
void pruneArchives().catch(() => {});
try {
  const info = await fetch('/api/info');
  if (info.ok) {
    const settings = await info.json();
    processor = settings.processor || processor;
    readingBudgets = settings.readingBudgets;
  }
} catch {}
async function archive(source) {
  try {
    await saveArchive(source);
    source.archived = true;
  } catch {
    source.archived = false;
    toast('Stockage local indisponible. Garde cette page ouverte jusqu’au récit.');
  }
}
function persist() {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({
        draft: { ...draft, sources: draft.sources.map(({ messages, selected, ...meta }) => meta) },
        furthest,
        result,
      }),
    );
  } catch {
    toast('Le navigateur garde ce brouillon en mémoire jusqu’à la fermeture de la page.');
  }
}
function toast(s) {
  const el = document.querySelector('#toast');
  el.textContent = s;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
function error(s) {
  const el = document.querySelector('#notice');
  if (!el) {
    toast(s);
    return;
  }
  el.textContent = s;
  el.hidden = false;
  el.scrollIntoView({ block: 'nearest' });
}
function notice() {
  return '<div id="notice" role="alert" hidden></div>';
}
function modal(title, body) {
  dialog.innerHTML = `<div class="dialog-head"><h2>${title}</h2><button class="round" aria-label="Fermer" data-act="close">${asset('x')}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}
async function archiveCurrent() {
  const current = result;
  if (!current || current.archived) return;
  const id = await saveReport(current).catch(() => { throw Error(archiveFailure); });
  current.reportId = id;
  current.archived = true;
  if (result === current) persist();
}
function linkTo(n) {
  const hash = n === 0 ? '' : n === 6 ? '#histoire' : n === 7 ? '#mes-rapports' : '#etape-' + n;
  if (location.hash !== hash) history.pushState({}, '', location.pathname + hash);
  void route(true);
}
async function route(focusHeading = false) {
  const version = ++routeVersion;
  const path = location.hash;
  const archive = /^#rapport\/([a-f0-9-]+)$/.exec(path);
  archivedReport = null;
  if (path === '#mes-rapports' || archive) {
    step = archive ? 8 : 7;
    libraryCards = [];
    libraryStatus = 'Chargement…';
    render();
    try {
      const data = archive ? await getReport(archive[1]) : await listReports();
      if (version !== routeVersion) return;
      libraryStatus = '';
      if (archive) {
        archivedReport = data;
        if (!data) libraryStatus = 'Ce rapport est introuvable dans ce navigateur.';
      } else libraryCards = data;
    } catch {
      if (version !== routeVersion) return;
      libraryStatus = 'Impossible d’ouvrir les archives dans ce navigateur.';
    }
  } else {
    step = path === '#histoire' && result ? 6 : /^#etape-[1-5]$/.test(path)
      ? Math.min(+path.slice(-1), furthest) : 0;
  }
  render();
  if (focusHeading) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    root.querySelector('main h1')?.focus({ preventScroll: true });
  }
}
function go(n) {
  furthest = Math.max(furthest, n);
  persist();
  linkTo(n);
}
function top() {
  return `<header class="step-header"><div class="step-track"><button data-act="back" aria-label="Étape précédente" class="back">${asset('chevron', 21)}</button><progress value="${step}" max="5" aria-label="Progression"></progress><span>${step} sur 5</span><button data-act="home" class="exit" aria-label="Revenir à l’accueil">${asset('x', 17)}</button></div></header>`;
}
function button(label, action = 'next', style = 'blue next') {
  return `<button class="${style}" data-act="${action}">${label}</button>`;
}
function choice(action, id, visual, title, subtitle, color, selected = false) {
  return `<button class="choice ${selected ? 'chosen' : ''}" data-act="${action}" data-id="${id}" ${action === 'tone' ? `aria-pressed="${selected}"` : ''}><span class="tile ${color}">${visual}</span><span class="choice-text"><strong>${title}</strong><small>${subtitle}</small></span>${selected ? '<span class="choice-check">✓</span>' : ''}</button>`;
}
const field = (label, name, placeholder, limit, multi = false) =>
  `<label class="field"><span>${label}</span>${multi ? `<textarea data-field="${name}" rows="3" maxlength="${limit}" placeholder="${placeholder}">${h(draft[name])}</textarea>` : `<input data-field="${name}" maxlength="${limit}" value="${h(draft[name])}" placeholder="${placeholder}">`}</label>`;
function startOptions() {
  return `<h1 tabindex="-1">Qu’est-ce que tu me confies&nbsp;?</h1><p class="intro">Un groupe de famille, quelques messages ou un bon souvenir. Choisis ton point de départ.</p><div class="choices">${choice('method', 'file', chatLogo, 'Une conversation WhatsApp', 'Importe un export .txt ou .zip, sans médias.', 'green')}${choice('method', 'paste', '💬', 'Des messages copiés', 'Colle un échange de WhatsApp, iMessage ou ailleurs.', 'lilac')}${choice('method', 'memory', '🎄', 'Un souvenir de famille', 'Raconte-moi la tablée avec tes propres mots.', 'peach')}</div>${catalog ? button('Reprendre les invités de mon ancien carnet', 'legacy', 'link') : ''}`;
}
function sourceRows() {
  return draft.sources
    .map(
      (s) =>
        `<div class="source"><div class="source-tick">✓</div><div><strong>${h(s.name)}</strong><small>${s.count} message${s.count > 1 ? 's' : ''} · ${s.authors.length} auteur${s.authors.length > 1 ? 's' : ''}${s.messages ? '' : ' · Réimporte ce fichier pour lire tous ses messages'}</small></div><button class="round" data-act="remove-source" data-id="${s.id}" aria-label="Retirer ${h(s.name)}">${asset('x', 16)}</button></div>`,
    )
    .join('');
}
function sourceStep() {
  const type = draft.method || 'file';
  const title =
    type === 'file'
      ? 'Glisse ta conversation ici.'
      : type === 'paste'
        ? 'Colle les messages du groupe.'
        : 'Raconte-moi le dernier Noël.';
  let input =
    type === 'file'
      ? `<label id="drop" class="drop"><input id="file" type="file" accept=".zip,.txt" multiple><span class="upload-ico">${asset('upload', 28)}</span><strong>Choisir un fichier</strong><small>WhatsApp · TXT ou ZIP · 12 Mo par fichier</small></label><button class="link help" data-act="help">Comment exporter mon chat WhatsApp ?</button>`
      : type === 'paste'
        ? `<label class="field"><span>La conversation</span><textarea id="paste" rows="6" maxlength="1200000" placeholder="Léa : Je prends le fromage.&#10;Papa : J’ai déjà sorti les deux appareils.">${h(scratch)}</textarea></label><button class="outline" data-act="add-paste">Ajouter cet échange</button>`
        : field(
            'Un moment que tout le monde se rappelle',
            'memory',
            'Le jour où Fred a apporté deux appareils à raclette pour sept personnes…',
            1100,
            true,
          );
  return `<h1 tabindex="-1">${title}</h1><p class="intro">${type === 'memory' ? 'Une scène précise suffit. Tu présenteras les invités juste après.' : 'Tu choisiras ensuite les personnes qui seront vraiment à table.'}</p>${type !== 'memory' ? `<div class="switcher"><button data-act="switch" data-id="file" aria-pressed="${type === 'file'}">Fichier</button><button data-act="switch" data-id="paste" aria-pressed="${type === 'paste'}">Texte copié</button></div>` : ''}${input}${type !== 'memory' ? '<details class="date-format"><summary>Format des dates du chat</summary><select id="order" aria-label="Format des dates"><option value="auto">Détection automatique</option><option value="dmy">Jour / mois / année</option><option value="mdy">Mois / jour / année</option></select><p>En cas d’ambiguïté, la détection automatique utilise jour / mois.</p></details>' : ''}<div class="source-list">${sourceRows()}</div>${notice()}<div class="step-foot">${button('Continuer')}</div>`;
}
function guestRow(g, i) {
  return `<div class="guest-row ${g.included ? '' : 'off'}"><div class="guest-top"><label class="include"><input type="checkbox" data-guest="included" data-id="${g.id}" ${g.included ? 'checked' : ''}><span class="checkmark">${asset('check', 14)}</span><span>${g.included ? 'À table' : 'Absent du repas'}</span></label>${g.manual ? `<button data-act="remove-guest" data-id="${g.id}" class="round" aria-label="Retirer cet invité">${asset('x', 15)}</button>` : ''}</div><label class="field compact"><span>Prénom ou surnom</span><input aria-label="Prénom du convive ${i + 1}" data-guest="name" data-id="${g.id}" maxlength="60" value="${h(g.name)}" placeholder="Ex. Mamie Jo" ${g.included ? '' : 'disabled'}></label><div class="field compact"><label for="trait-${g.id}">Son caractère ou sa petite manie <i>Facultatif</i></label><textarea id="trait-${g.id}" data-guest="trait" data-id="${g.id}" rows="2" maxlength="${traitLimit}" placeholder="Ex. Elle recompte les points à chaque partie de belote." ${g.included ? '' : 'disabled'}>${h(g.trait)}</textarea><div class="voice-tools"><button type="button" class="voice-button" data-act="dictate" data-id="${g.id}" aria-label="Dicter · ${h(g.name || 'cet invité')}" aria-pressed="false" ${g.included ? '' : 'disabled'}>${asset('mic', 18)}<span>Dicter</span></button><button type="button" class="link" data-act="cancel-voice" hidden>Annuler</button><span class="voice-status" role="status"></span></div></div></div>`;
}
function mapping() {
  if (!draft.sources.length) return '';
  return `<details class="mappings"><summary>Associer les noms du chat aux invités</summary><p>« Maman » et « Sylvie » peuvent être la même personne. Associe leurs messages à une seule fiche et décoche la fiche en double.</p>${draft.sources.map((s) => `<h3>${h(s.name)}</h3>${s.authors.map((a, i) => `<label class="mapline"><span>${h(a.raw)}</span><select data-map="${s.id}" data-index="${i}"><option value="">Écarter les messages</option>${draft.guests.map((g) => `<option value="${g.id}" ${s.mapping[i] === g.id ? 'selected' : ''}>${h(g.name || 'Invité sans prénom')}</option>`).join('')}</select></label>`).join('')}`).join('')}</details>`;
}
function guestStep() {
  return `<h1 tabindex="-1">Qui passe à table&nbsp;?</h1><p class="intro">Passe le téléphone à ta droite. Quelle qualité ou petite manie te fait tout de suite penser à cette personne ? Écris-la ou touche « Dicter ».</p><p class="dictation-note">À la fin de la dictée, OpenRouter transcrit le vocal en français. Tu peux ensuite modifier le texte.</p><div class="guest-list">${draft.guests.map(guestRow).join('')}</div>${button('Ajouter un invité', 'add-guest', 'outline')}${mapping()}${notice()}<div class="step-foot">${button('Continuer')}</div>`;
}
function mealStep() {
  return `<h1 tabindex="-1">Qu’est-ce qu’on mange&nbsp;?</h1><p class="intro">Le menu et le décor me donnent de quoi planter la scène. Tu peux laisser une réponse ouverte.</p>${field('Au menu', 'menu', 'Ex. Huîtres, raclette et la fameuse bûche glacée', 350)}${field('Ça se passe où ?', 'place', 'Ex. Chez Papi, dans la véranda trop chauffée', 350)}${field('Le rituel qui revient chaque année', 'ritual', 'Ex. On ouvre les cadeaux par ordre d’âge. Tout le monde triche.', 350, true)}${field('Quel duo faut-il regarder à table ? <i>Facultatif</i>', 'duo', 'Ex. Quand Jo sort les cartes, Anna recompte toujours les points. Comment ça se passe chez vous ?', 350, true)}${notice()}<div class="step-foot">${button('Continuer')}</div>`;
}
function toneStep() {
  const count = draft.guests.filter((g) => g.included).length;
  const ids = new Set(draft.guests.filter((g) => g.included).map((g) => g.id));
  const total = draft.sources.reduce(
    (sum, s) => sum + s.authors.reduce((n, a, i) => n + (ids.has(s.mapping[i]) ? a.count : 0), 0),
    0,
  );
  return `<h1 tabindex="-1">Je le raconte comment&nbsp;?</h1><p class="intro">Choisis la voix de Claus pour ton réveillon.</p><div class="choices">${tones.map(([id, emoji, title, subtitle, color]) => choice('tone', id, emoji, title, subtitle, color, draft.tone === id)).join('')}</div><div class="recap">${santa()}<div><strong>${count} invité${count > 1 ? 's' : ''} à table</strong><small>${total ? total.toLocaleString('fr') + ' messages à lire · ' : ''}Une histoire et les indices qui l’ont inspirée.</small></div></div><p class="privacy-small">En lançant l’écriture, tu envoies tes réponses et tous les messages texte des auteurs retenus au service suivant : ${h(processor)}. Choisis des échanges que ta famille accepte de partager.</p>${notice()}<div class="step-foot">${button('Écrire mon réveillon', 'generate')}</div>`;
}
function writing() {
  return `<header class="nav">${brand()}</header><main class="writing" id="content"><h1 tabindex="-1">Claus écrit ton réveillon…</h1><p id="write-status" role="status">La tablée se prépare.</p><div class="dinner-card"><canvas class="dinner-stage" aria-hidden="true"></canvas><section class="analysis-tray"><header>${santa()}<div><strong id="scan-title"></strong><small id="scan-count"></small></div><span class="reading-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span></header><div class="reading-window" aria-hidden="true"><div id="reading-lines"></div><div class="reading-beam"></div></div></section></div>${button('Revenir à mes réponses', 'cancel', 'link')}</main>`;
}
function startWriting(input) {
  const lines = document.querySelector('#reading-lines');
  const hasChat = input.messages.length > 0;
  const entries = hasChat
    ? input.messages
    : [
        ...input.people.filter((p) => p.trait).map((p) => ({ label: p.name, text: p.trait })),
        ...[
          ['Souvenir', input.memory],
          ['Menu', input.menu],
          ['Lieu', input.place],
          ['Rituel', input.ritual],
          ['Duo', input.duo],
        ]
          .filter(([, s]) => s)
          .map(([label, text]) => ({ label, text })),
      ];
  document.querySelector('#scan-title').textContent = hasChat
    ? 'Dans la conversation'
    : 'Dans ton carnet de table';
  const noun = hasChat ? ['message', 'messages'] : ['indice', 'indices'];
  const n = entries.length,
    g = input.people.length;
  document.querySelector('#scan-count').textContent =
    n.toLocaleString('fr') +
    ' ' +
    noun[Number(n > 1)] +
    ' · ' +
    g +
    ' ' +
    (g === 1 ? 'invité' : 'invités');
  let offset = 0;
  function showLines() {
    lines.replaceChildren();
    for (let j = 0; j < Math.min(n, 3); j++) {
      const m = entries[(offset + j) % n];
      const row = document.createElement('div'),
        name = document.createElement('b'),
        quote = document.createElement('span');
      row.className = 'reading-line';
      name.textContent = hasChat ? input.people[m.person].name : m.label;
      quote.textContent = m.text.slice(0, 160);
      row.append(name, quote);
      lines.append(row);
    }
    offset = (offset + 1) % Math.max(n, 1);
  }
  showLines();
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const timer =
    n > 3
      ? setInterval(() => {
          if (!preference.matches && !document.hidden) showLines();
        }, 2200)
      : null;
  const stopDinner = animateDinner(document.querySelector('.dinner-stage'), input.people);
  return () => {
    clearInterval(timer);
    stopDinner();
  };
}
function storyText() {
  const { story, names } = step === 8 ? archivedReport : result;
  return [
    story.title,
    'Une fiction personnalisée de Noël 2026',
    story.opening,
    ...story.acts.map((a) => a.body),
    story.lastLine,
    'Les invités dans cette fiction',
    ...story.cast.map((p) => names[p.person] + ' — ' + p.line),
  ].join('\n\n');
}
function libraryPage() {
  const colors = ['honey', 'rose', 'mint', 'lilac'];
  const icons = ['🎁', '💌', '🎄', '✨'];
  const date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const cards = libraryCards.map((c, index) => {
    const color = (libraryCards.length - 1 - index) % colors.length;
    return `<a href="#rapport/${h(c.id)}" class="report-card ${colors[color]}"><span class="card-icon" aria-hidden="true">${icons[color]}</span><span><strong>${h(c.title)}</strong><small>${h(c.guests.join(', '))}</small><small>Archivé le ${h(date.format(c.savedAt))}</small></span></a>`;
  }).join('');
  return `<header class="nav">${brand()}</header><main class="report-library" id="content">
    <h1 tabindex="-1">Mes rapports</h1><p class="intro">Tes réveillons enregistrés dans ce navigateur.</p>
    ${libraryStatus ? `<p role="status">${h(libraryStatus)}</p>` : ''}
    <div class="report-grid">${cards}<button class="report-card" data-act="start"><span class="new-icon">${asset('plus')}</span><strong>Nouveau réveillon</strong></button></div>
    ${!result && draft.method ? button('Reprendre mon brouillon', 'resume', 'link draft-link') : ''}
    ${result && !result.archived ? '<a href="#histoire" class="draft-link">Revoir le rapport de cet onglet</a>' : ''}
  </main>`;
}
function storyPage(data, archived = false) {
  const { story, refs, names, lecture } = data;
  const quotes = (ids) => [...new Set(ids || [])]
    .filter((id) => refs?.[id])
    .map((id) => `<blockquote><b>${h(refs[id].label)}</b>${h(refs[id].text)}</blockquote>`).join('');
  const portraits = story.cast.map((p) => `<section class="guest-reading">
    <h3>${h(names[p.person])}</h3>
    ${p.observation ? `<p>${h(p.observation)}</p><details class="clues"><summary>Voir les messages</summary>${quotes(p.refs)}</details>` : ''}
    <p><b>Le pari de Claus.</b> ${h(p.line)}</p></section>`).join('');
  const sources = story.acts.map((a) => `<section><h3>${h(a.title)}</h3>${quotes(a.refs)}</section>`).join('');
  return `<header class="nav">${brand()}${libraryLink}</header>
    <main class="story-page" id="content"><div class="byline">${santa()}<span>Une fiction de Claus · Noël 2026</span></div>
    <h1 tabindex="-1">${h(story.title)}</h1><p class="lede">${h(story.opening)}</p>
    <div class="narrative">${story.acts.map((a) => `<article><p>${h(a.body)}</p></article>`).join('')}</div>
    <div class="punch">${santa()}<p>${h(story.lastLine)}</p></div>
    <details class="cast"><summary>Les invités sous la loupe</summary>${portraits}</details>
    <details class="clues scene-sources"><summary>Ce qui a inspiré l’histoire</summary>${sources}</details>
    ${lecture ? `<p class="privacy-small">${h(lecture.writer)} · ${lecture.messages} messages lus${lecture.blocks ? ` par ${h(lecture.reader)}` : ''}</p>` : ''}
    <div class="story-actions">${button('Télécharger le récit', 'download', 'blue')}${button('Partager', 'share-story', 'outline')}${archived ? '' : button('Modifier mes réponses', 'revise', 'outline')}${button('Nouveau réveillon', 'start', 'outline')}${archived ? button('Supprimer ce rapport', 'delete-report', 'link') : ''}</div></main>`;
}
function render() {
  voice.cancel();
  stopWriting();
  stopWriting = () => {};
  retryFiles = [];
  seq++;
  if (!step) {
    root.innerHTML = landing();
    document.title = 'Noël 2026 · Ton réveillon raconté par Claus';
    return;
  }
  if (step === 7 || step === 8) {
    if (step === 7) root.innerHTML = libraryPage();
    else if (archivedReport) root.innerHTML = storyPage(archivedReport, true);
    else root.innerHTML = `<header class="nav">${brand()}${libraryLink}</header><main class="report-library" id="content"><h1>Rapport archivé</h1><p role="status">${h(libraryStatus)}</p></main>`;
    document.title = (archivedReport?.story.title || 'Mes rapports') + ' · Noël 2026';
    return;
  }
  if (task) {
    root.innerHTML = writing();
    return;
  }
  if (step === 6 && result) {
    root.innerHTML = storyPage(result);
    document.title = result.story.title + ' · Noël 2026';
    return;
  }
  document.title = stages[step - 1] + ' · Noël 2026';
  root.innerHTML =
    top() +
    `<main class="step enter" id="content"><div class="step-by">${santa()}<span>Claus</span></div>${[startOptions, sourceStep, guestStep, mealStep, toneStep][step - 1]()}</main>`;
  if (step === 2) {
    const select = document.querySelector('#order');
    if (select) select.value = draft.order || 'auto';
    wireDrop();
  }
}
function wireDrop() {
  const drop = document.querySelector('#drop');
  if (!drop) return;
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('drag');
  };
  drop.ondragleave = () => drop.classList.remove('drag');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('drag');
    ingestFiles(e.dataTransfer.files);
  };
  drop.querySelector('input').onchange = (e) => ingestFiles(e.target.files);
}
async function ingestFiles(files) {
  if (busy || !files.length) return;
  retryFiles = [];
  busy = true;
  const mark = seq,
    copy = {
      ...draft,
      guests: structuredClone(draft.guests),
      sources: draft.sources.map((s) => ({ ...s })),
    },
    list = [...files];
  const status = document.querySelector('#drop strong');
  const orderSelect = document.querySelector('#order');
  if (orderSelect) orderSelect.disabled = true;
  if (status) status.textContent = 'Lecture du fichier…';
  try {
    const added = [];
    for (const f of list)
      added.push(
        await addChat(
          copy,
          await readExport(f),
          f.name.replace(/\.(txt|zip)$/i, '').replace(/^_chat$/i, 'Groupe de famille'),
          copy.order || 'auto',
        ),
      );
    if (seq !== mark) return;
    await Promise.all(added.map(archive));
    if (seq !== mark) return;
    draft = copy;
    persist();
    render();
    toast('Conversation ajoutée.');
  } catch (e) {
    if (seq === mark) {
      if (e instanceof ChatDateError) {
        retryFiles = list;
        if (orderSelect) orderSelect.closest('details').open = true;
      }
      const picker = document.querySelector('#file');
      if (picker) picker.value = '';
      if (status) status.textContent = 'Choisir un fichier';
      error(e.message);
    }
  } finally {
    if (orderSelect) orderSelect.disabled = false;
    busy = false;
  }
}
async function pasteChat() {
  if (!scratch.trim()) throw Error('Colle quelques messages avec le prénom de chaque auteur.');
  const added = await addChat(
    draft,
    scratch,
    'Messages copiés ' + (draft.sources.length + 1),
    draft.order || 'auto',
  );
  await archive(added);
  scratch = '';
  persist();
}
async function next() {
  if (step === 2) {
    if (busy) throw Error('Le fichier est en cours de lecture.');
    if (draft.method === 'paste' && scratch.trim()) await pasteChat();
    if (draft.method === 'memory' && !draft.memory.trim())
      throw Error('Écris au moins un détail du repas ou du dernier Noël.');
    if (draft.method !== 'memory' && !draft.sources.length)
      throw Error(
        'Ajoute une discussion pour continuer, ou choisis un souvenir à la première étape.',
      );
    if (!draft.guests.length)
      draft.guests.push({ id: uid(), name: '', trait: '', manual: true, included: true });
  }
  if (step === 3) {
    if (voice.isActive()) throw Error('Termine la dictée ou annule-la avant de continuer.');
    if (draft.guests.some((g) => g.included && g.trait.length > traitLimit))
      throw Error('Raccourcis le portrait à 900 caractères avant de continuer.');
    payload(draft);
  }
  if (step === 4) {
    const p = payload(draft);
    if (
      !p.messages.length &&
      !p.memory &&
      !p.menu &&
      !p.place &&
      !p.ritual &&
      !p.duo &&
      !p.people.some((g) => g.trait)
    )
      throw Error(
        'Il me manque un détail pour écrire sur votre famille. Donne-moi un plat, un lieu ou un rituel.',
      );
  }
  go(step + 1);
}
async function generate() {
  if (task) return;
  let input = payload(draft);
  const controller = new AbortController();
  task = controller;
  render();
  window.scrollTo(0, 0);
  try {
    stopWriting = startWriting(input);
    root.querySelector('h1')?.focus({ preventScroll: true });
    await archiveCurrent();
    controller.signal.throwIfAborted();
    const data = await requestStory(
      input,
      readingBudgets,
      controller.signal,
      (status) => {
        if (task === controller) document.querySelector('#write-status').textContent = status;
      },
      readingNotes,
    );
    if (task !== controller) return;
    result = {
      ...data,
      reportId: crypto.randomUUID(),
      names: Object.fromEntries(input.people.map((g, i) => ['P' + (i + 1), g.name])),
    };
    persist();
    await archiveCurrent().catch(() => toast(archiveFailure));
    if (task !== controller) return;
    task = null;
    linkTo(6);
  } catch (e) {
    if (task !== controller) return;
    task = null;
    render();
    error(e.name === 'AbortError' ? 'La rédaction a été interrompue.' : e.message);
  }
}
async function newDinner() {
  await archiveCurrent();
  cancel();
  const oldSources = draft.sources;
  readingNotes.clear();
  draft = blank();
  scratch = '';
  result = null;
  furthest = 1;
  persist();
  linkTo(1);
  await Promise.all(oldSources.map((source) => discardArchive(source.id).catch(() => {})));
}
function cancel() {
  task?.abort();
  task = null;
}
async function share(story) {
  const text = story ? storyText() : location.origin + '/';
  if (navigator.share) {
    try {
      await navigator.share(
        story ? { title: (archivedReport || result).story.title, text } : { title: 'Noël 2026', url: text },
      );
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(story ? 'Récit copié.' : 'Lien de l’application copié.');
  } catch {
    modal(
      story ? 'Partager le récit' : 'Partager l’application',
      `<p>Copie le texte ci-dessous.</p><textarea readonly>${h(text)}</textarea>`,
    );
    dialog.querySelector('textarea').select();
  }
}
function download() {
  const u = URL.createObjectURL(new Blob([storyText()], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = u;
  a.download = 'Mon-reveillon-Noel-2026.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}
root.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'paste') {
    scratch = el.value;
    return;
  }
  if (el.dataset.field) {
    draft[el.dataset.field] = el.value;
    persist();
    return;
  }
  if (el.dataset.guest) {
    const g = draft.guests.find((x) => x.id === el.dataset.id);
    if (!g) return;
    if (el.dataset.guest === 'included') {
      g.included = el.checked;
      persist();
      render();
    } else {
      g[el.dataset.guest] = el.value;
      persist();
    }
  }
});
root.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'order') {
    draft.order = el.value;
    persist();
    if (retryFiles.length) void ingestFiles(retryFiles);
  }
  if (el.dataset.map) {
    const s = draft.sources.find((s) => s.id === el.dataset.map);
    s.mapping[el.dataset.index] = el.value;
    persist();
  }
});
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  const main = root.querySelector('main');
  if (main) {
    main.tabIndex = -1;
    main.focus();
  }
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const a = el.dataset.act,
    id = el.dataset.id;
  try {
    if (a === 'dictate') {
      await voice.press(el);
      return;
    }
    if (a === 'cancel-voice') {
      voice.cancel();
      return;
    }
    if (a === 'close') {
      dialog.close();
      return;
    }
    if (a === 'home') {
      cancel();
      linkTo(0);
    }
    if (a === 'start') {
      if (draft.method && !result) {
        modal('Recommencer le questionnaire ?', `<p>Ton brouillon en cours sera remplacé. Tes rapports archivés restent disponibles.</p><div class="modal-actions">${button('Garder mon brouillon', 'close', 'outline')}${button('Recommencer', 'fresh', 'blue')}</div>`);
      } else await newDinner();
    }
    if (a === 'fresh') { dialog.close(); await newDinner(); }
    if (a === 'resume') linkTo(Math.min(furthest, 5));
    if (a === 'delete-report' && archivedReport) {
      modal('Supprimer ce rapport ?', `<p>« ${h(archivedReport.story.title)} » sera effacé des archives de ce navigateur.</p><div class="modal-actions">${button('Annuler', 'close', 'outline')}${button('Supprimer', 'confirm-delete-report', 'blue')}</div>`);
    }
    if (a === 'confirm-delete-report' && step === 8 && archivedReport) {
      const id = location.hash.slice('#rapport/'.length);
      await deleteReport(id);
      if (result?.reportId === id) { result = null; persist(); }
      dialog.close();
      linkTo(7);
    }
    if (a === 'back') {
      linkTo(Math.max(0, step - 1));
    }
    if (a === 'method') {
      draft.method = id;
      go(2);
    }
    if (a === 'switch') {
      draft.method = id;
      persist();
      render();
    }
    if (a === 'help') {
      modal(
        'Exporter ton chat WhatsApp',
        '<ol><li>Ouvre la discussion à importer dans WhatsApp.</li><li>Sur iPhone, touche le nom du groupe ou du contact, puis « Exporter discussion ». Sur Android, ouvre ⋮ puis « Plus » et « Exporter discussion ».</li><li>Choisis « Sans médias » et enregistre le fichier. Ici, sélectionne le TXT ou le ZIP obtenu.</li></ol><a href="https://faq.whatsapp.com/1180414079177245/" rel="noreferrer" target="_blank">Aide officielle WhatsApp</a>',
      );
    }
    if (a === 'privacy') {
      modal(
        'Tes données',
        `<p>Les exports sont lus dans ton navigateur. Quand tu demandes ton récit, les noms, les réponses et tous les messages texte des auteurs retenus sont transmis pour génération (${h(processor)}). Cette application ne conserve aucun historique de récits sur son serveur.</p><p>Le brouillon reste dans cet onglet. Les rapports terminés, leurs portraits et leurs extraits cités sont archivés dans ce navigateur. Tu peux les supprimer depuis « Mes rapports ». Les conversations sont chiffrées dans le navigateur avec une clé propre à la session. Elles expirent après sept jours. « Nouveau réveillon » ouvre un questionnaire vide. Le partage et le téléchargement incluent le récit et les portraits, sans la rubrique des extraits sources.</p>${draft.method || result ? button('Effacer cette session', 'reset', 'outline') : ''}`,
      );
    }
    if (a === 'add-paste') {
      if (busy) return;
      busy = true;
      try {
        await pasteChat();
        render();
        toast('Messages ajoutés.');
      } finally {
        busy = false;
      }
    }
    if (a === 'remove-source') {
      await discardArchive(id).catch(() => {});
      removeSource(draft, id);
      persist();
      render();
    }
    if (a === 'add-guest') {
      if (draft.guests.filter((g) => g.included).length >= 16)
        throw Error('Tu peux inclure jusqu’à seize invités dans un récit.');
      const g = { id: uid(), name: '', trait: '', manual: true, included: true };
      draft.guests.push(g);
      persist();
      render();
      root.querySelector('[data-guest="name"][data-id="' + g.id + '"]').focus();
    }
    if (a === 'remove-guest') {
      draft.guests = draft.guests.filter((g) => g.id !== id);
      for (const s of draft.sources)
        for (const k of Object.keys(s.mapping)) if (s.mapping[k] === id) s.mapping[k] = '';
      persist();
      render();
    }
    if (a === 'next') {
      el.disabled = true;
      try {
        await next();
      } finally {
        el.disabled = false;
      }
    }
    if (a === 'tone') {
      draft.tone = id;
      persist();
      render();
      root.querySelector('[data-act="tone"][data-id="' + id + '"]')?.focus();
    }
    if (a === 'generate') await generate();
    if (a === 'cancel') {
      cancel();
      render();
    }
    if (a === 'revise') {
      go(draft.sources.some((s) => !s.messages) ? 2 : 3);
    }
    if (a === 'share-app') {
      if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
        modal(
          'Partager l’application',
          '<p>Cette preview fonctionne sur cet ordinateur. Une fois l’application hébergée, ce bouton partagera son adresse publique. Tu peux déjà partager le texte de ton récit depuis sa dernière page.</p>',
        );
      } else await share(false);
    }
    if (a === 'share-story') await share(true);
    if (a === 'download') download();
    if (a === 'reset')
      modal(
        'Effacer cette session ?',
        `<p>Le brouillon et le résultat de cet onglet seront effacés. Tu peux supprimer tes rapports archivés depuis « Mes rapports ».</p><div class="modal-actions">${button('Garder mon récit', 'close', 'outline')}${button('Effacer la session', 'confirm-reset', 'blue')}</div>`,
      );
    if (a === 'confirm-reset') {
      dialog.close();
      await Promise.all(draft.sources.map((s) => discardArchive(s.id).catch(() => {})));
      readingNotes.clear();
      draft = blank();
      scratch = '';
      result = null;
      furthest = 1;
      sessionStorage.removeItem(key);
      linkTo(1);
    }
    if (a === 'legacy' && catalog) {
      readingNotes.clear();
      draft = blank();
      draft.method = 'memory';
      draft.guests = catalog.guests.map((g) => ({
        id: uid(),
        name: g.name,
        trait: g.role || '',
        included: true,
        manual: true,
      }));
      go(3);
    }
  } catch (err) {
    error(err.message);
  }
});
window.addEventListener('pagehide', () => {
  voice.cancel();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) voice.cancel();
});
window.addEventListener('hashchange', () => {
  cancel();
  if (dialog.open) dialog.close();
  void route(true);
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
route();
import('./store.js')
  .then((m) => m.readMeal())
  .then((data) => {
    if (data && !data.demo && data.guests?.length) {
      catalog = data;
      if (step === 1) render();
    }
  })
  .catch(() => {});
