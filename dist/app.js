import { demoMeal, emptyMeal } from './demo.js';
import { readMeal, saveMeal } from './store.js';
import { analyze, allMessages, directPairs, sourceLabel, plural, uid } from './engine.js';
import { icon } from './icons.js';
import { startImport } from './import.js';

export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const $ = (s) => document.querySelector(s),
  dialog = $('#modal'),
  content = $('#modal-content');
const pages = {
  overview: ['Vue d’ensemble', 'grid'],
  guests: ['Convives', 'users'],
  sources: ['Conversations', 'chat'],
  report: ['Rapport du repas', 'book'],
};
let saved = null,
  storeError = '';
try {
  saved = await readMeal();
} catch {
  storeError =
    'Le stockage du navigateur est indisponible. Autorisez-le pour enregistrer votre carnet.';
}
let meal = saved || demoMeal(),
  results = [],
  messages = [],
  reading = null,
  aiBusy = false,
  menu = false,
  toastTimer;
const dateFormat = (s, short = false) =>
  s
    ? new Intl.DateTimeFormat(
        'fr-FR',
        short
          ? { day: 'numeric', month: 'short', year: 'numeric' }
          : { day: 'numeric', month: 'long', year: 'numeric' },
      ).format(new Date(s.slice(0, 10) + 'T12:00:00'))
    : '';
const page = () =>
  Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
const guest = (id) => meal.guests.find((g) => g.id === id);
const source = (id) => meal.sources.find((s) => s.id === id);
const btn = (action, label, cls = 'soft', ic = '', id = '') =>
  '<button class="' +
  cls +
  '" data-do="' +
  action +
  '" data-id="' +
  esc(id) +
  '">' +
  (ic ? icon(ic, 17) : '') +
  label +
  '</button>';
const link = (key, title, cls = 'textlink') =>
  '<a href="#' + key + '" class="' + cls + '">' + title + '</a>';
function nav(key) {
  return (
    '<a href="#' +
    key +
    '" class="nav-item ' +
    (page() === key ? 'active' : '') +
    '" ' +
    (page() === key ? 'aria-current="page"' : '') +
    '>' +
    icon(pages[key][1]) +
    pages[key][0] +
    '</a>'
  );
}
function notify(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500);
}
function openDialog(title, html) {
  const opening = !dialog.open;
  content.innerHTML =
    '<div class="dialog-top"><h2 id="dialog-title">' +
    title +
    '</h2><button class="iconbtn" data-do="close" aria-label="Fermer">' +
    icon('x') +
    '</button></div>' +
    html;
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  if (opening) dialog.showModal();
  else content.querySelector('input,button,select')?.focus();
  dialog.scrollTop = 0;
}
function showError(error) {
  const msg = error.message || String(error);
  const box = content.querySelector('[role="alert"]');
  if (dialog.open && box) {
    box.textContent = msg;
    box.hidden = false;
  } else notify(msg);
}
async function commit(next) {
  if (storeError) throw new Error(storeError);
  const rev = saved?.revision || 0;
  await saveMeal(next, rev);
  saved = next ? { ...next, revision: rev + 1 } : null;
  meal = saved || demoMeal();
  reading = null;
  dialog.close();
  render();
}
const editable = () => structuredClone(meal.demo ? saved || emptyMeal() : meal);
function avatar(g, cls = '') {
  const inside = Number.isInteger(g.portrait)
    ? '<img src="assets/guest-' + g.portrait + '.webp" alt="">'
    : esc(
        g.name
          .split(/\s+/)
          .map((s) => s[0])
          .slice(0, 2)
          .join('')
          .toUpperCase(),
      );
  return '<span class="avatar ' + cls + '">' + inside + '</span>';
}
function personTile(g) {
  return (
    '<button class="person" data-do="guest" data-id="' +
    g.id +
    '">' +
    avatar(g) +
    '<strong>' +
    esc(g.name) +
    '</strong><small>' +
    esc(g.role || 'Convive') +
    '</small></button>'
  );
}
function sourceRow(s) {
  return (
    '<button class="source-row" data-do="source" data-id="' +
    s.id +
    '"><span class="source-icon ' +
    s.kind +
    '">' +
    icon(s.kind === 'note' ? 'note' : s.kind === 'duo' ? 'chat' : 'users', 19) +
    '</span><span class="source-copy"><strong>' +
    esc(s.name) +
    '</strong><small>' +
    sourceLabel(s) +
    ' · ' +
    (s.kind === 'note' ? '1 témoignage' : plural(s.messages.length, 'message')) +
    '</small></span>' +
    icon('chevron', 15) +
    '</button>'
  );
}
function art(r) {
  return ['cake', 'cards', 'camera'].includes(r.art)
    ? '<img class="spot-art" src="assets/' + r.art + '.webp" alt="">'
    : '<span class="spot-icon">' + icon(r.art, 34) + '</span>';
}
function scenarioCard(r) {
  const tier =
    r.level === 'Indices croisés' ? 'high' : r.level === 'Sujet récurrent' ? 'mid' : 'low';
  return (
    '<button class="forecast" data-do="scenario" data-id="' +
    r.id +
    '"><div class="card-top"><span class="eyebrow">' +
    esc(r.label) +
    '</span>' +
    art(r) +
    '</div><h3>' +
    esc(r.title) +
    '</h3><p>' +
    esc(r.scene) +
    '</p><div class="card-foot"><span class="signal ' +
    tier +
    '"><i></i><i></i><i></i></span>' +
    r.level +
    '</div></button>'
  );
}
const blank = (title, desc, action = '', label = '') =>
  '<div class="blank"><span class="blank-star">' +
  icon('spark', 26) +
  '</span><h3>' +
  title +
  '</h3><p>' +
  desc +
  '</p>' +
  (action ? btn(action, label) : '') +
  '</div>';
function hero() {
  let title = esc(meal.name);
  if (meal.name === 'Le réveillon des Martin') title = 'Le réveillon <em>des Martin</em>';
  return (
    '<section class="hero"><div class="hero-picture"></div><span class="hstar hs1">✦</span><span class="hstar hs2">✧</span><span class="hstar hs3">✧</span><div class="hero-copy"><div class="hero-label">' +
    icon('snow', 16) +
    ' LE CARNET DU RÉVEILLON</div><h1>' +
    title +
    '</h1><div class="hero-meta"><span>' +
    icon('calendar', 16) +
    dateFormat(meal.date) +
    '</span><b>·</b><span>' +
    icon('users', 17) +
    plural(meal.guests.length, 'convive') +
    '</span></div></div></section>'
  );
}
function overview() {
  return (
    hero() +
    '<section class="forecast-section"><div class="section-head"><h2>Les prévisions du repas</h2>' +
    link('report', 'Lire le rapport') +
    '</div>' +
    (results.length
      ? '<div class="forecast-grid">' + results.slice(0, 3).map(scenarioCard).join('') + '</div>'
      : blank(
          'Le carnet attend ses premiers indices',
          messages.length
            ? 'Aucun thème du carnet ne ressort encore. Ajoutez un souvenir précis.'
            : 'Une conversation de groupe ou un souvenir suffit pour commencer.',
          'import',
          'Ajouter une source',
        )) +
    '</section><div class="lower-grid"><section class="panel"><div class="panel-head"><h2>Autour de la table</h2><span class="count">' +
    meal.guests.length +
    '</span></div>' +
    (meal.guests.length
      ? '<div class="people-strip">' + meal.guests.slice(0, 5).map(personTile).join('') + '</div>'
      : '<p class="muted">La liste des invités est ouverte.</p>') +
    '<div class="panel-foot">' +
    link('guests', 'Voir les convives') +
    '</div></section><section class="panel"><div class="panel-head"><h2>Les conversations</h2><span class="count">' +
    meal.sources.length +
    '</span></div>' +
    (meal.sources.length
      ? '<div class="source-list">' + meal.sources.slice(0, 3).map(sourceRow).join('') + '</div>'
      : '<p class="muted">Ajoutez un échange ou une contribution.</p>') +
    '<div class="panel-foot">' +
    link('sources', 'Voir toutes les sources') +
    '</div></section></div>'
  );
}
const pageHead = (kicker, title, desc, action = '') =>
  '<div class="page-head"><div><span class="eyebrow">' +
  kicker +
  '</span><h1>' +
  title +
  '</h1><p>' +
  desc +
  '</p></div>' +
  action +
  '</div>';
function guestsPage() {
  return (
    pageHead(
      'LE CARNET DU RÉVEILLON',
      'Autour de la table',
      'Les invités du repas et les voix présentes dans vos sources.',
      btn('addGuest', 'Ajouter un convive', 'soft', 'plus'),
    ) +
    (meal.guests.length
      ? '<div class="guest-grid">' +
        meal.guests
          .map((g) => {
            const n = messages.filter((m) => m.person === g.id).length;
            return (
              '<button class="guest-card" data-do="guest" data-id="' +
              g.id +
              '">' +
              avatar(g) +
              '<h3>' +
              esc(g.name) +
              '</h3><p>' +
              esc(g.role || 'Convive') +
              '</p><span class="mini">' +
              (n ? plural(n, 'intervention') : 'Voix à recueillir') +
              '</span></button>'
            );
          })
          .join('') +
        '</div>'
      : blank(
          'Qui sera à table ?',
          'Ajoutez les prénoms des personnes présentes.',
          'addGuest',
          'Ajouter un convive',
        ))
  );
}
function sourcesPage() {
  return (
    pageHead(
      'LES INDICES DU REPAS',
      'Les conversations',
      'Rassemblez un groupe, des échanges à deux et les souvenirs des invités.',
      btn('note', 'Ajouter un souvenir', 'soft', 'note'),
    ) +
    (meal.sources.length
      ? '<section class="panel wide-list">' + meal.sources.map(sourceRow).join('') + '</section>'
      : blank(
          'Votre première source',
          'Importez un export WhatsApp ou collez une discussion.',
          'import',
          'Importer',
        )) +
    '<div class="explain">' +
    icon('lock') +
    'Les textes sont conservés dans ce navigateur. Vous pouvez retirer chaque source de votre carnet.</div>'
  );
}
function evidenceHTML(m) {
  const g = guest(m.person),
    s = source(m.source);
  return (
    '<figure class="evidence"><blockquote>« ' +
    esc(m.text.slice(0, 550)) +
    (m.text.length > 550 ? '…' : '') +
    ' »</blockquote><figcaption>' +
    esc(g?.name || 'Convive') +
    ' · ' +
    esc(s?.name || '') +
    (m.date ? ' · ' + dateFormat(m.date, true) : '') +
    '</figcaption></figure>'
  );
}
function coverage() {
  const active = new Set(messages.map((m) => m.person)),
    silent = meal.guests.filter((g) => !active.has(g.id));
  const contributions = new Set(meal.sources.map((s) => s.by).filter(Boolean));
  const pairs = directPairs(meal),
    potential = (meal.guests.length * (meal.guests.length - 1)) / 2;
  const pairNote = potential
    ? '<details class="pair-detail"><summary>' +
      (pairs.length + ' ' + (pairs.length > 1 ? 'duos documentés' : 'duo documenté')) +
      ' sur ' +
      potential +
      ' possibles</summary><p>' +
      (pairs.length
        ? pairs.map((ids) => esc(ids.map((id) => guest(id)?.name || '').join(' et '))).join(' · ') +
          '. '
        : '') +
      'Un duo est compté quand les deux invités prennent la parole dans une discussion privée identifiée. Vous pouvez approfondir le rapport avec le souvenir d’un autre convive.</p></details>'
    : '';
  return (
    '<section class="panel coverage"><div class="panel-head"><h2>Ce que le carnet couvre</h2></div><div class="metrics"><div><strong>' +
    active.size +
    ' / ' +
    meal.guests.length +
    '</strong><span>convives entendus</span></div><div><strong>' +
    meal.sources.length +
    '</strong><span>sources</span></div><div><strong>' +
    contributions.size +
    '</strong><span>contributeurs identifiés</span></div></div><p>' +
    (silent.length
      ? 'Voix à recueillir : ' + esc(silent.map((g) => g.name).join(', ')) + '. '
      : '') +
    (contributions.size === 1
      ? 'Les apports proviennent d’une seule personne. Un souvenir raconté par un autre invité élargirait la lecture.'
      : contributions.size === 0
        ? 'Le nom de la personne ayant apporté un export est facultatif.'
        : 'Plusieurs personnes ont apporté du contexte au repas.') +
    ' Les échanges du groupe documentent la discussion commune. Un lien entre deux invités se vérifie dans leurs échanges directs.</p>' +
    pairNote +
    '</section>'
  );
}
function reportPage() {
  const list = results
    .map(
      (r) =>
        '<details class="report-item"><summary><span class="report-art">' +
        art(r) +
        '</span><div><small class="eyebrow">' +
        r.label +
        '</small><h3>' +
        esc(r.title) +
        '</h3></div><span class="mini">' +
        r.level +
        '</span>' +
        icon('chevron', 16) +
        '</summary><div class="report-body">' +
        scenarioDetail(r) +
        '</div></details>',
    )
    .join('');
  return (
    pageHead(
      'LE CARNET DU RÉVEILLON',
      'Le rapport du repas',
      'Des scènes possibles, avec les indices qui les ont inspirées.',
      btn('download', 'Exporter le rapport', 'soft', 'save'),
    ) +
    coverage() +
    '<div class="section-head"><h2>Les scènes possibles</h2></div>' +
    (list ||
      blank(
        'Encore peu d’indices',
        'Un souvenir d’un précédent Noël peut suffire à lancer une piste.',
        'note',
        'Ajouter un souvenir',
      )) +
    '<section class="panel ai-panel"><h2>Lecture approfondie</h2><p>Un modèle Ollama installé sur cet ordinateur peut proposer des scènes inédites à partir d’extraits du carnet.</p>' +
    btn('ai', aiBusy ? 'Lecture en cours…' : 'Lire avec Ollama', 'soft', 'spark') +
    (reading
      ? '<div class="ai-result">' +
        reading
          .map(
            (r) =>
              '<h3>' +
              esc(r.title) +
              '</h3><p>' +
              esc(r.scene) +
              '</p>' +
              r.evidence.map(evidenceHTML).join(''),
          )
          .join('') +
        '</div>'
      : '') +
    '</section>'
  );
}
function scenarioDetail(r) {
  return (
    '<p class="lead">' +
    esc(r.scene) +
    '</p><p>' +
    esc(r.attribution) +
    ' ' +
    plural(r.contexts, 'contexte') +
    ' · ' +
    plural(r.people.length, 'voix', '') +
    ' · ' +
    plural(r.evidence.length, 'indice') +
    '.</p><div class="question"><strong>À glisser à table</strong><em>' +
    esc(r.question) +
    '</em></div><h3>Les indices du carnet</h3>' +
    r.evidence.slice(0, 6).map(evidenceHTML).join('') +
    (r.evidence.length > 6
      ? '<p class="muted">6 extraits affichés sur ' + r.evidence.length + '.</p>'
      : '')
  );
}
function render() {
  results = analyze(meal);
  messages = allMessages(meal);
  const current = page();
  $('#shell').innerHTML =
    '<aside class="side ' +
    (menu ? 'open' : '') +
    '"><a class="brand" href="#overview"><img src="assets/ornament.svg" alt=""><span>Noël <em>2026</em></span></a><div class="side-body"><div class="nav-group"><div class="eyebrow">MON CARNET</div>' +
    nav('overview') +
    nav('guests') +
    nav('sources') +
    '</div><div class="nav-group"><div class="eyebrow">LES PRÉVISIONS</div>' +
    nav('report') +
    '</div></div><div class="side-bottom">' +
    btn('help', 'Guide d’import', 'side-link', 'help') +
    btn('settings', 'Mon repas', 'side-link', 'gear') +
    '<div class="private">' +
    icon('lock', 15) +
    ' Espace local et privé</div></div></aside>' +
    (menu ? '<button class="scrim" data-do="menu" aria-label="Fermer le menu"></button>' : '') +
    '<main id="main" tabindex="-1"><header class="topbar"><button class="mobile-menu iconbtn" data-do="menu" aria-label="Menu">' +
    icon('menu') +
    '</button><div class="crumb">Mon carnet ' +
    icon('chevron', 13) +
    ' <strong>' +
    pages[current][0] +
    '</strong></div><div class="top-actions">' +
    (meal.demo ? '<button class="demo-badge" data-do="settings"><i></i>Mode démo</button>' : '') +
    btn(
      'import',
      '<span>Importer<span class="import-long"> une conversation</span></span>',
      'primary',
      'upload',
    ) +
    '</div></header><div class="page-content">' +
    (current === 'overview'
      ? overview()
      : current === 'guests'
        ? guestsPage()
        : current === 'sources'
          ? sourcesPage()
          : reportPage()) +
    '</div></main>';
  document.title = pages[current][0] + ' · Noël 2026';
}
function detailGuest(id) {
  const g = guest(id);
  if (!g) return;
  const n = messages.filter((m) => m.person === id).length;
  openDialog(
    esc(g.name),
    '<div class="guest-intro">' +
      avatar(g) +
      '<div><strong>' +
      esc(g.role || 'Convive') +
      '</strong><p>' +
      plural(n, 'intervention') +
      ' dans le carnet</p></div></div><h3>Sources où cette personne s’exprime</h3>' +
      (meal.sources
        .filter((s) => s.messages.some((m) => m.person === id))
        .map(sourceRow)
        .join('') || '<p class="muted">Aucune intervention pour le moment.</p>') +
      (!meal.demo
        ? '<div class="form-actions">' +
          btn('editGuest', 'Modifier', 'soft', 'pencil', id) +
          btn('deleteGuest', 'Retirer', 'danger', 'trash', id) +
          '</div>'
        : ''),
  );
}
function detailSource(id) {
  const s = source(id);
  if (!s) return;
  openDialog(
    esc(s.name),
    '<p class="muted">' +
      sourceLabel(s) +
      ' · ' +
      plural(s.messages.length, 'intervention') +
      (s.by ? ' · Apport de ' + esc(guest(s.by)?.name || 'ce convive') : '') +
      '</p>' +
      s.messages
        .slice(0, 30)
        .map((m) => evidenceHTML({ ...m, source: id }))
        .join('') +
      (s.messages.length > 30 ? '<p>Les 30 premières interventions sont affichées.</p>' : '') +
      (!meal.demo ? btn('deleteSource', 'Retirer cette source', 'danger', 'trash', id) : ''),
  );
}
function guestForm(id) {
  const g = guest(id);
  openDialog(
    g ? 'Modifier le convive' : 'Ajouter un convive',
    '<form id="guest-form"><p class="muted">' +
      (meal.demo
        ? 'Ce convive sera ajouté à votre carnet personnel.'
        : 'Le prénom suffit. Vous pourrez associer ses messages à l’import.') +
      '</p><label>Prénom<input name="name" required maxlength="60" value="' +
      esc(g?.name || '') +
      '"></label><label>Lien familial <small>facultatif</small><input name="role" maxlength="60" value="' +
      esc(g?.role || '') +
      '" placeholder="Ex. Ma sœur"></label><p role="alert" hidden></p><div class="form-actions"><button class="primary">Enregistrer</button></div></form>',
  );
  $('#guest-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = new FormData(e.target),
        n = editable(),
        name = d.get('name').trim(),
        role = d.get('role').trim();
      if (!name) throw Error('Indiquez un prénom.');
      if (g) {
        let dest = n.guests.find((x) => x.id === id);
        dest.name = name;
        dest.role = role;
      } else n.guests.push({ id: uid(), name, role });
      await commit(n);
      notify('Convive enregistré.');
    } catch (err) {
      showError(err);
    }
  };
}
function settings() {
  const next = editable();
  openDialog(
    meal.demo ? 'Votre carnet de Noël' : 'Mon repas',
    '<form id="meal-form"><p class="muted">' +
      (meal.demo
        ? 'Vous explorez le repas fictif des Martin. Créez votre carnet pour réunir vos propres invités.'
        : 'Le titre et la date apparaissent sur la couverture du carnet.') +
      '</p><label>Nom du repas<input name="name" required maxlength="80" value="' +
      esc(next.name) +
      '"></label><label>Date du repas<input type="date" name="date" required value="' +
      next.date +
      '"></label><p role="alert" hidden></p><div class="form-actions"><button class="primary">' +
      (meal.demo ? 'Ouvrir mon carnet' : 'Enregistrer') +
      '</button></div></form>' +
      (!meal.demo
        ? '<div class="settings-extra">' +
          btn('demo', 'Explorer la démo', 'textlink') +
          btn('deleteMeal', 'Effacer mon carnet', 'danger') +
          '</div>'
        : ''),
  );
  $('#meal-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const v = new FormData(e.target);
      next.name = v.get('name').trim();
      next.date = v.get('date');
      if (!next.name) throw Error('Indiquez un titre.');
      await commit(next);
      notify('Carnet enregistré.');
    } catch (err) {
      showError(err);
    }
  };
}
function confirmAction(title, desc, action) {
  openDialog(
    title,
    '<p>' +
      desc +
      '</p><p role="alert" hidden></p><div class="form-actions">' +
      btn('close', 'Annuler') +
      '<button id="confirm-action" class="primary">Confirmer</button></div>',
  );
  $('#confirm-action').onclick = async () => {
    try {
      await action();
    } catch (e) {
      showError(e);
    }
  };
}
function help() {
  openDialog(
    'Importer une conversation',
    '<p>Votre groupe familial est un bon point de départ. Ajoutez ensuite un échange privé ou le souvenir d’un autre invité si une voix manque.</p><h3>Depuis WhatsApp</h3><ol><li>Ouvrez la conversation à exporter.</li><li>Sur iPhone, touchez le nom du groupe ou du contact puis « Exporter discussion ». Sur Android, ouvrez le menu ⋮, puis « Plus » et « Exporter discussion ».</li><li>Choisissez « Sans médias » et enregistrez le fichier. Déposez le TXT ou le ZIP dans le carnet.</li></ol><h3>Depuis une autre messagerie</h3><p>Collez des lignes au format « Prénom : message ». À l’étape suivante, associez chaque nom à un convive ou écartez-le du repas.</p><p><a href="https://faq.whatsapp.com/1180414079177245/" target="_blank" rel="noreferrer">Consulter l’aide WhatsApp</a></p><div class="form-actions">' +
      btn('import', 'Importer une conversation', 'primary', 'upload') +
      '</div>',
  );
}
function downloadReport() {
  const lines = [
    meal.name,
    dateFormat(meal.date),
    meal.demo ? 'CARNET DE DÉMONSTRATION' : 'CARNET PERSONNEL',
    '',
    'Convives : ' + meal.guests.map((g) => g.name).join(', '),
    'Sources : ' +
      meal.sources.length +
      ' ; voix présentes : ' +
      new Set(messages.map((m) => m.person)).size +
      '/' +
      meal.guests.length,
    '',
    'Scénarios au conditionnel. La force des indices décrit les échanges disponibles.',
    '',
  ];
  for (const r of results)
    lines.push(
      r.title,
      r.scene,
      r.level + ' · ' + r.attribution,
      'À glisser à table : ' + r.question,
      ...r.evidence
        .slice(0, 6)
        .map(
          (m) =>
            '  « ' +
            m.text.slice(0, 550) +
            ' » — ' +
            guest(m.person).name +
            ', ' +
            source(m.source).name,
        ),
      '',
    );
  if (!results.length) lines.push('Aucune scène suffisamment documentée pour le moment.');
  if (reading)
    for (const r of reading)
      lines.push(
        'Lecture approfondie · ' + r.title,
        r.scene,
        ...r.evidence.map(
          (m) =>
            '  « ' +
            m.text.slice(0, 550) +
            ' » — ' +
            guest(m.person).name +
            ', ' +
            source(m.source).name,
        ),
        '',
      );
  const url = URL.createObjectURL(
    new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'noel-2026-rapport.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function readAI() {
  if (aiBusy) return;
  if (!messages.length) {
    notify('Ajoutez d’abord une source au carnet.');
    return;
  }
  const targetMeal = meal;
  aiBusy = true;
  render();
  try {
    const { model } = await (await fetch('/api/model')).json();
    if (!model) {
      openDialog(
        'Lecture avec Ollama',
        '<p>Le rapport du carnet est disponible ci-dessous avec ses indices. La lecture libre requiert un modèle de conversation installé dans Ollama sur cet ordinateur.</p><p>Si vous utilisez déjà Ollama, lancez-le avec un modèle local, puis réessayez.</p><div class="form-actions">' +
          btn('close', 'Revenir au rapport') +
          '</div>',
      );
      return;
    }
    // Round-robin across sources prevents a large family group from hiding a short testimony.
    const buckets = meal.sources
      .map((s) => messages.filter((m) => m.source === s.id))
      .filter((x) => x.length);
    const sample = [];
    for (let i = 0; sample.length < 60 && buckets.some((b) => i < b.length); i++)
      for (const b of buckets) if (b[i] && sample.length < 60) sample.push(b[i]);
    const evidence = sample.map((m, i) => ({
      id: i + 1,
      author: guest(m.person).name,
      context: source(m.source).name,
      text: m.text.slice(0, 550),
    }));
    const response = await fetch('/api/reading', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evidence }),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    if (meal !== targetMeal) return;
    reading = data.scenes.map((x) => ({ ...x, evidence: x.refs.map((id) => sample[id - 1]) }));
    notify(reading.length ? 'Lecture locale prête.' : 'Le modèle estime les indices insuffisants.');
  } catch (e) {
    showError(e);
  } finally {
    aiBusy = false;
    render();
  }
}
document.addEventListener('click', async (event) => {
  if (menu && event.target.closest('.side a')) {
    menu = false;
    document.querySelector('.side')?.classList.remove('open');
    document.querySelector('.scrim')?.remove();
  }
  const el = event.target.closest('[data-do]');
  if (!el) return;
  const act = el.dataset.do,
    id = el.dataset.id;
  try {
    if (act === 'menu') {
      menu = !menu;
      render();
    }
    if (act === 'close') dialog.close();
    if (act === 'import' || act === 'note')
      startImport(
        { openDialog, commit, editable, esc, notify, showError, btn, icon, fromDemo: meal.demo },
        act === 'note' ? 'note' : 'file',
      );
    if (act === 'settings') settings();
    if (act === 'help') help();
    if (act === 'guest') detailGuest(id);
    if (act === 'source') detailSource(id);
    if (act === 'scenario') {
      const r = results.find((x) => x.id === id);
      if (r) openDialog(esc(r.title), scenarioDetail(r));
    }
    if (act === 'addGuest') guestForm();
    if (act === 'editGuest') guestForm(id);
    if (act === 'deleteSource')
      confirmAction(
        'Retirer cette source ?',
        'Ses indices seront retirés du rapport.',
        async () => {
          const n = editable();
          n.sources = n.sources.filter((s) => s.id !== id);
          await commit(n);
          notify('Source retirée.');
        },
      );
    if (act === 'deleteGuest')
      confirmAction(
        'Retirer ce convive ?',
        'Ses interventions seront effacées des sources de ce carnet. Les sources devenues vides seront retirées.',
        async () => {
          const n = editable();
          n.guests = n.guests.filter((g) => g.id !== id);
          n.sources = n.sources
            .map((s) => ({
              ...s,
              by: s.by === id ? '' : s.by,
              messages: s.messages.filter((m) => m.person !== id),
            }))
            .filter((s) => s.messages.length);
          await commit(n);
        },
      );
    if (act === 'deleteMeal')
      confirmAction(
        'Effacer mon carnet ?',
        'Les conversations, les souvenirs et les invités enregistrés dans ce navigateur seront effacés.',
        async () => {
          await commit(null);
          location.hash = 'overview';
          notify('Carnet personnel effacé.');
        },
      );
    if (act === 'demo') {
      meal = demoMeal();
      reading = null;
      dialog.close();
      location.hash = 'overview';
      render();
    }
    if (act === 'download') downloadReport();
    if (act === 'ai') await readAI();
  } catch (e) {
    showError(e);
  }
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
window.addEventListener('hashchange', () => {
  menu = false;
  dialog.close();
  render();
  window.scrollTo(0, 0);
});
render();
if (storeError) notify(storeError);
