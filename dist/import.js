import { parseChat, uid, clean, fingerprint, plural } from './engine.js';
import { unzipSync } from './vendor/fflate.js';

export async function readExport(file) {
  const limit = 12 * 1024 * 1024;
  if (file.size > limit)
    throw Error(
      'Le fichier dépasse 12 Mo. Exportez la discussion sans médias ou collez un extrait.',
    );
  if (/\.txt$/i.test(file.name)) return file.text();
  if (!/\.zip$/i.test(file.name))
    throw Error('Choisissez un fichier TXT ou ZIP, ou utilisez « Coller ».');
  const data = new Uint8Array(await file.arrayBuffer());
  let entries;
  try {
    let bytes = 0,
      count = 0;
    entries = unzipSync(data, {
      filter: (e) => {
        if (!/\.txt$/i.test(e.name) || /(?:^|\/)__MACOSX\/|(?:^|\/)\._/.test(e.name)) return false;
        bytes += e.originalSize;
        if (bytes > limit || ++count > 12) throw Error();
        return true;
      },
    });
  } catch {
    throw Error(
      'Archive illisible ou trop volumineuse. Sélectionnez directement le fichier TXT de la discussion.',
    );
  }
  const names = Object.keys(entries),
    preferred = names.filter((n) => /(?:^|\/)_chat\.txt$/i.test(n));
  const selected = preferred.length === 1 ? preferred[0] : names.length === 1 ? names[0] : '';
  if (!selected)
    throw Error('Sélectionnez un ZIP contenant une discussion ou extrayez son fichier TXT.');
  return new TextDecoder().decode(entries[selected]);
}

// A thread is the room where something was said. Multiple exports of that room share a context.
export function attachSource(meal, incoming, explicitThread = '') {
  const keys = new Set(incoming.messages.map(fingerprint));
  const unique = new Set(meal.sources.flatMap((s) => s.messages.map(fingerprint)));
  if ([...keys].every((k) => unique.has(k)))
    throw Error('Ces interventions figurent déjà dans le carnet.');
  const parties = (s) => [...new Set(s.messages.map((m) => m.person))].sort().join('|');
  const matches = meal.sources.filter(
    (s) =>
      s.kind === incoming.kind &&
      ((explicitThread && (s.thread || s.id) === explicitThread) ||
        (incoming.kind === 'note' && incoming.by === s.by) ||
        (incoming.kind === 'duo' &&
          parties(incoming) === parties(s) &&
          new Set(incoming.messages.map((m) => m.person)).size === 2) ||
        (incoming.kind !== 'note' && s.messages.some((m) => m.date && keys.has(fingerprint(m))))),
  );
  const threads = new Set(matches.map((s) => s.thread || s.id));
  const thread = matches[0]?.thread || matches[0]?.id || incoming.id;
  for (const s of meal.sources) if (threads.has(s.thread || s.id)) s.thread = thread;
  incoming.thread = thread;
  meal.sources.push(incoming);
}

export function startImport(ui, initialTab) {
  const { openDialog, editable, esc, commit, notify, btn, showError, icon, fromDemo } = ui;
  const draft = editable();
  let tab = initialTab,
    pasted = '',
    fileText = '',
    filename = '',
    noteAuthor = '',
    noteContent = '',
    order = 'dmy',
    parsed = [],
    title = '',
    fileSeq = 0;
  const box = () => document.querySelector('#modal-content');
  const settings = (label, name, options) =>
    '<label>' + label + '<select name="' + name + '">' + options + '</select></label>';
  const option = (value, label, selected = false) =>
    '<option value="' +
    esc(value) +
    '" ' +
    (selected ? 'selected' : '') +
    '>' +
    esc(label) +
    '</option>';
  const remember = () => {
    const area = box().querySelector('textarea');
    if (tab === 'paste' && area) pasted = area.value;
    if (tab === 'note' && area) {
      noteContent = area.value;
      noteAuthor = box().querySelector('[name=author]').value;
    }
  };
  function first() {
    openDialog(
      'Ajouter une source',
      '<div class="tabs" role="group" aria-label="Type d’entrée">' +
        [
          ['file', 'upload', 'Fichier'],
          ['paste', 'chat', 'Coller'],
          ['note', 'note', 'Souvenir'],
        ]
          .map(
            ([k, ic, label]) =>
              '<button class="' +
              (tab === k ? 'selected' : '') +
              '" data-tab="' +
              k +
              '" aria-pressed="' +
              (tab === k) +
              '">' +
              icon(ic, 16) +
              label +
              '</button>',
          )
          .join('') +
        '</div>' +
        (fromDemo
          ? '<p class="notice">Votre import ouvre votre carnet personnel. Les Martin restent dans la démo.</p>'
          : '') +
        '<form id="input-form">' +
        (tab === 'file'
          ? '<label id="drop" class="drop">' +
            icon('upload', 28) +
            '<strong id="file-name">' +
            esc(filename || 'Choisir une conversation') +
            '</strong><span>Déposez un fichier WhatsApp .txt ou .zip, sans médias.</span><input type="file" id="file" accept=".txt,.zip"></label>'
          : tab === 'paste'
            ? '<label>Texte de la conversation<textarea name="raw" rows="7" maxlength="1200000" required placeholder="Camille : Je prépare la bûche.&#10;Paul : Je prends les cartes !">' +
              esc(pasted) +
              '</textarea></label>'
            : '<label>Qui raconte ce souvenir ?<input name="author" required maxlength="60" placeholder="Prénom du convive" value="' +
              esc(noteAuthor) +
              '"></label><label>Qu’est-ce qui s’est passé la dernière fois ?<textarea required name="note" maxlength="5000" rows="5" placeholder="Un détail du dernier repas, une tradition ou un projet pour cette année…">' +
              esc(noteContent) +
              '</textarea></label>') +
        (tab !== 'note'
          ? '<details class="date-order"><summary>Format des dates</summary>' +
            settings(
              'Ordre dans votre export',
              'order',
              option('dmy', 'Jour / mois / année', order === 'dmy') +
                option('mdy', 'Mois / jour / année', order === 'mdy'),
            ) +
            '</details>'
          : '') +
        '<p class="hint">' +
        icon('lock', 15) +
        ' Choisissez des échanges que les personnes concernées acceptent de partager.</p><p role="alert" hidden></p><div class="form-actions">' +
        btn('help', 'Guide d’import', 'textlink') +
        '<button class="primary">Revoir les participants</button></div></form>',
    );
    box()
      .querySelectorAll('[data-tab]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            remember();
            fileSeq++;
            tab = b.dataset.tab;
            first();
          }),
      );
    const drop = box().querySelector('#drop');
    async function accept(file) {
      if (!file) return;
      const seq = ++fileSeq;
      const submit = box().querySelector('#input-form .primary');
      submit.disabled = true;
      try {
        const txt = await readExport(file);
        if (seq !== fileSeq || !drop?.isConnected) return;
        fileText = txt;
        filename = file.name;
        box().querySelector('#file-name').textContent = file.name;
        box().querySelector('[role=alert]').hidden = true;
      } catch (err) {
        if (seq === fileSeq && drop?.isConnected) {
          fileText = '';
          filename = '';
          box().querySelector('#file-name').textContent = 'Choisir une conversation';
          showError(err);
        }
      } finally {
        if (seq === fileSeq) submit.disabled = false;
      }
    }
    if (drop) {
      drop.querySelector('input').onchange = (e) => accept(e.target.files[0]);
      drop.ondragover = (e) => {
        e.preventDefault();
        drop.classList.add('dragging');
      };
      drop.ondragleave = () => drop.classList.remove('dragging');
      drop.ondrop = (e) => {
        e.preventDefault();
        drop.classList.remove('dragging');
        accept(e.dataTransfer.files[0]);
      };
    }
    box().querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      try {
        remember();
        order = new FormData(e.target).get('order') || order;
        if (tab === 'note') {
          if (!noteAuthor.trim() || !noteContent.trim())
            throw Error('Ajoutez un prénom et un souvenir.');
          parsed = [{ person: noteAuthor.trim(), date: '', text: noteContent.trim() }];
          title = 'Le souvenir de ' + noteAuthor.trim();
        } else {
          if (tab === 'file' && !filename) throw Error('Choisissez d’abord un fichier TXT ou ZIP.');
          parsed = parseChat(tab === 'file' ? fileText : pasted, order);
          if (!parsed.length)
            throw Error(
              'Aucun message reconnu. Utilisez un export WhatsApp texte ou des lignes « Prénom : message ».',
            );
          title =
            tab === 'file'
              ? filename.replace(/\.(txt|zip)$/i, '').replace(/^_chat$/i, 'Discussion familiale')
              : 'Discussion familiale';
        }
        review();
      } catch (err) {
        showError(err);
      }
    };
  }
  function review() {
    const authors = [...new Set(parsed.map((m) => m.person))];
    const guestOptions = draft.guests.map((g) => option(g.id, g.name)).join('');
    const formMap = authors
      .map((a, i) => {
        const match = draft.guests.find((g) => clean(g.name) === clean(a));
        return (
          '<div class="mapping"><label>' +
          esc(a) +
          '<select name="who' +
          i +
          '">' +
          option('new', 'Ajouter à la table', !match) +
          draft.guests.map((g) => option(g.id, g.name, g.id === match?.id)).join('') +
          option('skip', 'Écarter ses messages') +
          '</select></label><label class="new-name" ' +
          (match ? 'hidden' : '') +
          '>Prénom à table<input name="new' +
          i +
          '" value="' +
          esc(a.slice(0, 60)) +
          '" maxlength="60"></label></div>'
        );
      })
      .join('');
    openDialog(
      'Qui est autour de la table ?',
      '<form id="review-form"><p class="muted">' +
        plural(parsed.length, 'intervention') +
        ' · ' +
        plural(authors.length, 'auteur') +
        '. Associez les noms à vos invités. Les messages écartés seront oubliés.</p><label>Nom de la source<input name="title" required maxlength="100" value="' +
        esc(title.slice(0, 100)) +
        '"></label>' +
        (tab !== 'note'
          ? settings(
              'Type de conversation',
              'kind',
              option('', 'Choisissez le type', authors.length <= 2) +
                option('group', 'Groupe familial', authors.length > 2) +
                option('duo', 'Échange à deux'),
            ) +
            settings(
              'Discussion déjà importée',
              'thread',
              option('', 'Nouvelle ou détecter automatiquement') +
                draft.sources
                  .filter((s) => s.kind !== 'note')
                  .map((s) => option(s.thread || s.id, s.name))
                  .join(''),
            )
          : '') +
        formMap +
        (tab !== 'note'
          ? settings(
              'Qui a apporté cet échange ?',
              'by',
              option('', 'Non précisé') +
                authors
                  .map((name, i) => option('author:' + i, name + ' (dans cet échange)'))
                  .join('') +
                guestOptions,
            )
          : '') +
        '<p role="alert" hidden></p><div class="form-actions"><button type="button" id="back" class="soft">Retour</button><button type="submit" class="primary">Ajouter au carnet</button></div></form>',
    );
    const form = box().querySelector('form');
    box().querySelector('#back').onclick = first;
    authors.forEach(
      (a, i) =>
        (form.elements['who' + i].onchange = (e) => {
          form.elements['new' + i].closest('label').hidden = e.target.value !== 'new';
        }),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        const next = structuredClone(draft),
          d = new FormData(form),
          ids = new Map();
        authors.forEach((a, i) => {
          let id = d.get('who' + i);
          if (id === 'skip') return;
          if (id === 'new') {
            const name = d.get('new' + i).trim();
            if (!name) throw Error('Indiquez un prénom pour chaque nouveau convive.');
            id = uid();
            next.guests.push({ id, name, role: '' });
          }
          ids.set(a, id);
        });
        const messages = parsed
          .filter((m) => ids.has(m.person))
          .map((m) => ({ ...m, person: ids.get(m.person) }));
        if (!messages.length) throw Error('Gardez au moins une voix pour cette source.');
        const kind = tab === 'note' ? 'note' : d.get('kind'),
          selected = d.get('thread') || '';
        if (!kind)
          throw Error('Précisez si cet échange vient d’un groupe ou d’une discussion à deux.');
        if (kind === 'duo' && new Set(messages.map((m) => m.person)).size > 2)
          throw Error('Choisissez « Groupe familial » pour plus de deux personnes.');
        if (
          selected &&
          !next.sources.some((s) => (s.thread || s.id) === selected && s.kind === kind)
        )
          throw Error('Choisissez une discussion existante du même type.');
        const name = d.get('title').trim();
        if (!name) throw Error('Donnez un nom à la source.');
        let by = tab === 'note' ? messages[0].person : d.get('by') || '';
        if (by.startsWith('author:')) by = ids.get(authors[Number(by.split(':')[1])]) || '';
        attachSource(next, { id: uid(), name, kind, by, messages }, selected);
        await commit(next);
        notify('Source ajoutée. Les prévisions sont à jour.');
      } catch (err) {
        showError(err);
      } finally {
        submit.disabled = false;
      }
    };
  }
  first();
}
