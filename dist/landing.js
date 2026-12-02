export const santa = (cls = '') =>
  '<img class="santa ' + cls + '" src="/assets/claus.webp" alt="">';
export const brand = () =>
  '<button class="brand" data-act="home" aria-label="Noël 2026, accueil">' +
  santa() +
  '<span>Noël <strong>2026</strong></span></button>';
export const chatLogo =
  '<svg aria-hidden="true" viewBox="0 0 30 30" fill="none"><path d="M26 14.5a11.4 11.4 0 0 1-17 10L3 26l1.7-5.7a11.4 11.4 0 1 1 21.3-5.8Z" stroke="currentColor" stroke-width="2.3"/><path fill="currentColor" d="M10.6 8.5c-.8-.4-1.5.2-2 1-.7 1.3.1 3.3 1.8 5.4s4.4 4 7.1 4.8c1.5.4 3.4-.8 3.5-2 .1-.5-.5-.9-1.2-1.2l-2-.9c-.5-.2-.8.1-1.1.6l-.6.7c-2.1-.7-3.6-2-4.6-3.7l.8-1c.3-.3.3-.6.1-1l-1.2-2.6Z"/></svg>';
const bubbles =
  '<svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor"><path d="M28.5 14.6c0 6.2-5.6 11-12.5 11-1.9 0-3.8-.4-5.4-.9L4 27l1.9-5.6A10 10 0 0 1 3.5 15C3.5 8.9 9 4 16 4s12.5 4.6 12.5 10.6Z"/></svg>';
function cluster() {
  return (
    '<div class="constellation" aria-hidden="true"><div class="coin cousin"><img src="/assets/cousin.webp" alt=""></div><div class="coin whatsapp"><span>' +
    chatLogo +
    '</span></div><div class="coin gift">🎁</div><div class="coin hero-santa">' +
    santa() +
    '</div><div class="coin grandma"><img src="/assets/mamie.webp" alt=""></div><div class="coin laugh">😂</div><div class="coin imessage"><span>' +
    bubbles +
    '</span></div></div>'
  );
}
function sampleChat(copy) {
  const msgs = [
    ['Mamie', 'J’ai prévu léger cette année.', '18:42'],
    ['', 'On est combien déjà ?', '18:43'],
    ['Tonton Fred', 'Sept. J’apporte les deux raclettes.', '18:44'],
    ['Mamie', 'Parfait, j’ai pris trois kilos de fromage.', '18:45'],
    ['', 'Voilà. Léger.', '18:45'],
    ['Tonton Fred', 'Quelqu’un a une rallonge ?', '18:46'],
  ];
  return (
    '<div class="chat-sequence" ' +
    (copy ? 'aria-hidden="true"' : '') +
    '>' +
    msgs
      .map(
        ([n, t, at]) =>
          '<div class="bubble ' +
          (n ? 'left' : 'right') +
          (n === 'Tonton Fred' ? ' blue-name' : '') +
          '">' +
          (n ? '<b>' + n + '</b>' : '') +
          t +
          '<time>' +
          at +
          '</time></div>',
      )
      .join('') +
    '</div>'
  );
}
export const libraryLink = '<a class="outline library-link" href="#mes-rapports">Mes rapports <span aria-hidden="true">→</span></a>';
export function landing() {
  return (
    '<header class="nav">' +
    brand() +
    libraryLink +
    '</header><main id="content"><section class="hero">' +
    cluster() +
    '<h1>Envoie ton chat de famille.<br><span>Je te raconte ton réveillon.</span></h1><p>Donne-moi vos messages, le menu et deux ou trois dossiers.<br class="desktop"> Je t’écris l’histoire du repas, de l’apéro à la bûche.</p><button class="blue big" data-act="start">' +
    'Nouveau réveillon <span aria-hidden="true">→</span>' +
    '</button></section>' +
    '<section class="preview" aria-label="Exemple fictif de conversation et de récit"><div class="chat-window"><div class="chat-head"><span class="group-emoji">🎄</span><div><strong>Noël chez Mamie</strong><small>Groupe de famille · exemple fictif</small></div><span class="wa-small">' +
    chatLogo +
    '</span></div><div class="chat-mask"><div class="chat-body">' +
    sampleChat(false) +
    sampleChat(true) +
    '</div><div class="scan-zone" aria-hidden="true"><div class="scan-line"></div><span>' +
    santa() +
    '</span></div></div></div>' +
    '<div class="excerpt"><div class="excerpt-by">' +
    santa() +
    '<span>L’extrait de Claus</span></div><h2>Le léger selon Mamie</h2><p>Chez Mamie, « léger » se mesure au nombre de prises disponibles. Fred entre avec un appareil à raclette dans chaque main. Quelqu’un lui demande où poser son manteau. Il a déjà repéré les rallonges.</p><button class="link" data-act="start">Écrire mon histoire</button></div></section></main>' +
    '<footer><span>Noël 2026</span><div><button data-act="privacy">Confidentialité</button><button data-act="share-app">Partager l’appli</button></div></footer>'
  );
}
