# Noël 2026

Un carnet pour imaginer les scènes du prochain repas de famille à partir de conversations choisies et de souvenirs racontés par les convives. L’accueil présente le réveillon fictif des Martin. Le premier import ouvre un carnet personnel indépendant.

## Ouvrir la preview

Depuis ce dépôt, avec Node.js 22 ou ultérieur, lancez la commande suivante.

```sh
npm start
```

Ouvrez [le carnet local](http://localhost:2026/). Le serveur écoute sur la boucle locale, au port 2026. Pour choisir un autre port, utilisez `PORT=3026 npm start`. Les polices, illustrations et outils d’import sont inclus dans le dépôt. Le parcours standard fonctionne hors ligne et sans clé API. Les tests se lancent avec `npm test`.

## Le parcours à cinq

1. Donnez un nom au repas et indiquez les invités dans **Mon repas** et **Convives**. Un invité peut figurer à table même s’il n’écrit jamais dans le groupe.
2. Importez le groupe familial. WhatsApp propose d’exporter une discussion depuis sa fiche ou son menu. Choisissez « Sans médias » et déposez le TXT ou le ZIP. Depuis une autre messagerie, collez un extrait avec un auteur en début de ligne, par exemple `Camille : Je prends le trépied.`
3. Rattachez les noms aux invités. « Mamie » sur un téléphone et « Madeleine » sur un autre peuvent rejoindre la même fiche. Écartez les personnes absentes. Indiquez qui apporte la source si vous le savez.
4. Lisez **Ce que le carnet couvre**. Avec cinq convives, il existe dix duos possibles. Un groupe où cinq personnes parlent renseigne la discussion collective. Quatre conversations privées apportées par la même personne peuvent documenter quatre duos tout en laissant six duos inobservés.
5. Enrichissez un angle précis. Si Camille et Madeleine parlent toutes deux du dessert dans le groupe, leur duo peut préciser leurs propositions. Si Paul écrit peu, son récit du dernier Noël peut être plus informatif qu’un deuxième export du groupe. Un proche peut transmettre un court extrait choisi à l’organisateur ou lui dicter un souvenir.
6. Ouvrez une scène pour lire les extraits et leur provenance. Le rapport texte s’exporte depuis **Rapport du repas**. Retirer une source ou un convive recalcule la lecture.

Pour essayer le moteur avec ses propres données, voici un petit échange fictif à coller.

```text
Élodie : J’apporte le puzzle commencé au dernier Noël.
Hugo : Le puzzle a encore deux cents pièces à placer !
```

## Architecture implémentée

| Élément | Rôle |
| --- | --- |
| Repas | Titre, date et liste explicite de convives. Le carnet personnel est conservé dans IndexedDB pour cette origine et ce profil de navigateur. |
| Source | Groupe, discussion privée ou souvenir. Identité facultative du contributeur. Plusieurs exports peuvent documenter une seule conversation. |
| Intervention | Auteur rattaché à un convive, horodatage si disponible, texte et provenance. Les lignes système simples et les médias usuels sont écartés lors de la lecture. |
| Contexte | Groupe, duo ou témoignage d’un convive. Les deux interlocuteurs doivent avoir écrit dans un échange privé pour qu’un duo apparaisse dans la couverture. |
| Scénario | Sujet, hypothèse au conditionnel, voix concernées, extraits d’origine et question à glisser à table. |

L’import se fait dans le navigateur. Le rapprochement des identités précède le dédoublonnage pour reconnaître aussi un export dans lequel un contact porte un autre nom. Les empreintes utilisent l’auteur, la date à la minute et le texte normalisé. Une copie complète est signalée. En cas de chevauchement partiel, les deux sources conservent leur provenance et chaque intervention compte une fois dans le calcul. Deux exports d’un duo ayant les mêmes interlocuteurs partagent un contexte. Pour un groupe, le chevauchement d’interventions datées ou le choix explicite de la discussion à l’import permet de réunir les exports. Deux groupes distincts contenant les mêmes personnes peuvent rester séparés.

Le moteur local recherche des sujets du repas et des mots repris par plusieurs invités ou à plusieurs dates. Il présente les données disponibles, les réserves qu’il reconnaît et les voix manquantes. La mention « Indices croisés » décrit une convergence entre plusieurs voix et plusieurs contextes. Le nombre d’apporteurs apparaît séparément. Le classement n’a pas été calibré sur des repas réellement observés. Ironie, homonymes, textes reformulés et horodatages issus de fuseaux différents demandent une relecture.

Les fichiers d’origine sont lus en mémoire. IndexedDB conserve le texte des interventions retenues, y compris leurs extraits privés. **Conversations** permet de retirer une source. **Mon repas → Effacer mon carnet** efface le carnet personnel de cette origine. Un rapport déjà téléchargé reste un fichier indépendant. Les données de démonstration sont fictives.

### Lecture libre avec un modèle local

Le rapport standard est disponible dès l’import. Le bouton **Lire avec Ollama** propose en complément une génération libre si un modèle de conversation local est installé et lancé sur la machine. Le serveur interroge Ollama sur la boucle locale, écarte les modèles distants déclarés et envoie jusqu’à soixante extraits, répartis entre les sources. Les identifiants de citation renvoyés par le modèle sont vérifiés avant affichage. Cette vérification garantit que les références existent. Le lecteur peut vérifier l’interprétation en ouvrant les extraits concernés. Le résultat génératif reste dans la mémoire de la page et peut être inclus dans l’export du rapport. [API de conversation Ollama](https://docs.ollama.com/api/chat)

### Évolution vers des contributions depuis plusieurs téléphones

La version locale réunit les apports sur l’ordinateur de l’organisateur. Pour une version collaborative, conserver le même modèle de données et ajouter un espace de repas avec un lien individuel par convive. Chaque invité préparerait son extrait dans son navigateur, vérifierait les noms et choisirait les éléments à transmettre. Un identifiant de contribution permettrait son retrait et le recalcul des scènes concernées. La vue partagée publierait les scènes approuvées, avec un choix distinct pour rendre une citation visible aux autres invités. La qualité peut ensuite se mesurer après le repas en demandant pour chaque scène « arrivée », « en partie » ou « absente », avec une comparaison selon le nombre de points de vue disponibles.

## Pourquoi des exports WhatsApp

What Brandon Thinks décrit un parcours d’import de chat, d’identification des participants puis de lecture du rapport. Le site accepte les groupes de famille et décrit également un rapport croisant plusieurs fils. Noël 2026 reprend le parcours d’import et ajoute une table d’invités indépendante des conversations. [FAQ de What Brandon Thinks](https://www.whatbrandonthinks.com/faq)

L’export volontaire est documenté par WhatsApp et fonctionne discussion par discussion. La Cloud API de Meta sert la messagerie d’entreprise avec un numéro professionnel. La documentation consultée ne fournit pas d’API officielle ouverte à une application grand public pour aspirer toutes les archives privées d’un compte personnel. [Exporter une discussion](https://faq.whatsapp.com/1180414079177245/) · [Plateforme WhatsApp Business](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview)

Le projet communautaire de Luke Harries lie un appareil par QR code et expose les messages synchronisés à travers MCP. WhatsApp indique que les appareils liés reçoivent une partie de l’historique et que certaines conversations peuvent manquer. Le périmètre technique est celui du compte associé. Les échanges privés entre deux autres convives nécessitent un apport de l’un des deux. L’existence d’un connecteur ne confère aucune autorisation générale de collecte ou de réutilisation commerciale. Les conditions de WhatsApp encadrent notamment l’accès, la collecte et les usages non autorisés. Le carnet utilise les exports sélectionnés et invite à choisir des échanges que les participants acceptent de partager. [Projet WhatsApp MCP](https://github.com/lharries/whatsapp-mcp) · [Historique sur les appareils liés](https://faq.whatsapp.com/653480766448040/) · [Conditions WhatsApp](https://www.whatsapp.com/legal/terms-of-service)

## Repères dans le dépôt

- `dist/engine.js` lit les messages et calcule les sujets, les indices et les duos.
- `dist/import.js` gère le TXT, le ZIP, les souvenirs et la revue des identités.
- `dist/store.js` assure l’enregistrement transactionnel et détecte les modifications concurrentes.
- `dist/app.js` présente la démo, les imports, les extraits et le rapport.
- `server.mjs` sert les fichiers et relaie la lecture Ollama facultative.
- `test/engine.test.mjs` vérifie le traitement des exports et la couverture.
- `dist/assets/` contient les illustrations originales et les polices embarquées sous licence OFL. Les consignes de génération figurent dans [les crédits visuels](./dist/assets/licenses/illustrations.md).
