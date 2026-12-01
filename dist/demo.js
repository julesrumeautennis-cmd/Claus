export const emptyMeal = () => ({
  demo: false,
  name: 'Mon réveillon',
  date: '2026-12-24',
  guests: [],
  sources: [],
});

const rows = (list) => list.map(([date, person, text]) => ({ date, person, text }));
export function demoMeal() {
  return {
    demo: true,
    name: 'Le réveillon des Martin',
    date: '2026-12-24',
    guests: [
      ['mamie', 'Madeleine', 'Mamie'],
      ['paul', 'Paul', 'Papa'],
      ['cam', 'Camille', 'La sœur'],
      ['louis', 'Louis', 'Le frère'],
      ['sophie', 'Sophie', 'Maman'],
    ].map(([id, name, role], portrait) => ({ id, name, role, portrait })),
    sources: [
      {
        id: 'clan',
        name: 'Le clan Martin',
        kind: 'group',
        by: 'cam',
        messages: rows([
          ['2026-11-12 18:00', 'sophie', 'On se retrouve tous chez nous le 24 au soir ?'],
          [
            '2026-11-12 18:07',
            'paul',
            'Je ressors le tapis de belote. La revanche de Noël dernier vous attend.',
          ],
          ['2026-11-12 18:11', 'louis', 'Compte sur moi pour la belote, je tiens à ma revanche !'],
          [
            '2026-11-15 10:11',
            'mamie',
            'Pour la bûche, je garde la recette au beurre de ta grand-mère.',
          ],
          ['2026-11-15 10:16', 'cam', 'Et si on tentait une bûche au citron cette année ?'],
          [
            '2026-11-15 10:32',
            'sophie',
            'Je propose une photo de famille avant de servir. Après, on perd toujours quelqu’un.',
          ],
          ['2026-11-21 17:14', 'cam', 'Je prendrai le trépied pour notre photo de famille !'],
          ['2026-11-21 17:21', 'paul', 'Parfait, on vous attend pour dix-neuf heures.'],
        ]),
      },
      {
        id: 'duo',
        name: 'Camille & Madeleine',
        kind: 'duo',
        by: 'cam',
        messages: rows([
          ['2026-11-19 12:01', 'cam', 'Mamie, on essaie ma bûche au citron dimanche ?'],
          [
            '2026-11-19 12:06',
            'mamie',
            'Viens, on fera les deux bûches. Le jury familial tranchera.',
          ],
          ['2026-11-22 11:24', 'cam', 'Je prends les citrons au marché.'],
        ]),
      },
      {
        id: 'paul-note',
        name: 'Le souvenir de Paul',
        kind: 'note',
        by: 'paul',
        messages: rows([
          [
            '',
            'paul',
            'L’an dernier, notre partie de belote avec Louis a duré jusqu’à minuit. Il me réclame toujours sa revanche.',
          ],
        ]),
      },
    ],
  };
}
