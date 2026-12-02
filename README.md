# Claus · Noël 2026

Une web app en français qui transforme des conversations de famille et un questionnaire en fiction du prochain réveillon. Elle raconte une soirée d’un seul tenant. Après la chute, on peut explorer le comportement imaginé pour chaque invité et les messages qui ont inspiré le récit.

## Lancer la preview

Avec Node.js 22 ou ultérieur, créer le fichier de configuration une fois, depuis la racine du dépôt.

```sh
cp -n .env.example .env
```

Renseigner `OPENROUTER_API_KEY` dans `.env`, puis lancer `npm start` et ouvrir [localhost:2026](http://localhost:2026/). Le serveur relit la configuration des modèles à chaque génération. Les variables d’environnement du processus ont priorité. Le fichier privé est exclu de Git et de l’image Docker.

## Le parcours

1. Choisir un export WhatsApp, du texte copié ou un souvenir. Pour WhatsApp, exporter la discussion sans médias et sélectionner le TXT ou le ZIP. Claus accepte jusqu’à six discussions de 12 Mio chacune. [Aide WhatsApp](https://faq.whatsapp.com/1180414079177245/)
2. Vérifier les noms, associer les alias de plusieurs conversations et choisir les personnes à table. Une personne silencieuse peut être ajoutée à la main.
3. Décrire le menu, le lieu, un rituel ou un duo dont les réactions sont reconnaissables. Choisir le ton complice, piquant ou tendre.
4. Lancer l’écriture. Le rapport indique le modèle et le nombre de messages lus. Les sources de chaque scène sont consultables sur place. Le téléchargement et le partage contiennent uniquement la fiction et les portraits.

## Lecture et rédaction

Le navigateur lit le fichier sur place, reconnaît les messages textuels et applique les exclusions d’auteurs. Il transmet les messages retenus avec leur auteur, leur date si disponible et leur conversation. Un export identique est détecté à l’import. Deux exports partiellement superposés peuvent faire apparaître le même échange deux fois.

En mode OpenRouter, **Gemini 2.5 Flash-Lite** lit tous les messages retenus, même pour un petit groupe. Chaque bloc contient les messages dans l’ordre, avec un index des auteurs et des conversations. Le lecteur relève des échanges et leurs citations. Claus vérifie les citations et leur attribue l’auteur du message source. **Claude Sonnet 5.5** reçoit le questionnaire et les fiches pour écrire les quatre actes. Un dossier composé uniquement de souvenirs passe directement à la rédaction. Si un bloc échoue, la rédaction attend sa lecture. Sur la démo Vercel, l’onglet réutilise les blocs lus si tu modifies le ton ou le menu. Cette mémoire est effacée au rechargement ou au démarrage d’un nouveau réveillon. [Gemini 2.5 Flash-Lite](https://openrouter.ai/google/gemini-2.5-flash-lite) · [Claude Sonnet 5.5](https://openrouter.ai/anthropic/claude-sonnet-5.5)

Gemini repère des initiatives et leurs réactions dans le même fil. Il distingue la citation originale du comportement transposable à une autre situation. Le scénariste reçoit ces comportements avec leurs identifiants. Les citations originales restent consultables sous le récit. Un invité absent des notes peut être représenté par une phrase originale si le budget le permet. Le [prompt de Claus](./prompts/claus.md) demande à Claude de mettre en scène une chaîne de décisions. Avec des fiches de chat, Gemini propose aussi un synopsis court à partir de ces fiches. Claude prépare lui-même le synopsis pour les dossiers sans chat ou si celui de Gemini est indisponible. Ce synopsis reste en coulisses. Gemini relit le récit sans voir le synopsis. Si une décision ou la chute manque de préparation, Claude peut réécrire les seuls passages concernés. Les observations affichées dans les portraits renvoient aux messages de la personne, et ses actions au dîner sont présentées comme de la fiction. L’interface s’inspire du parcours public de What Brandon Thinks. [Histoire du produit](https://www.whatbrandonthinks.com/about) · [FAQ](https://www.whatbrandonthinks.com/faq)

## Données

Le brouillon reste dans le stockage de session de l’onglet. « Mes rapports » conserve chaque récit, ses portraits et les extraits cités dans IndexedDB sur ce navigateur. Le dernier rapport encore présent dans un ancien onglet est archivé à sa réouverture. Un rapport peut être supprimé depuis sa fiche. Les transcriptions sont chiffrées dans IndexedDB avec une clé dans ce stockage de session. Le navigateur efface ces transcriptions à l’ouverture suivante après leur expiration au bout de sept jours. « Nouveau réveillon » ouvre un questionnaire vierge et conserve les rapports archivés. Les anciens brouillons créés avec la sélection d’extraits demandent de réimporter le fichier original. L’ancien récit reste consultable.

Le clic sur « Écrire mon réveillon » envoie le dossier au serveur puis, en mode OpenRouter, aux fournisseurs utilisés pour la génération. Le serveur Node garde le dossier en mémoire pendant la requête. Pour régler la conservation côté fournisseur, consulter les [paramètres de confidentialité OpenRouter](https://openrouter.ai/settings/privacy).

## Configuration du serveur

| Variable | Rôle |
| --- | --- |
| `OPENROUTER_API_KEY` | Active OpenRouter. Clé privée côté serveur. |
| `MODEL_NAME` | Modèle de rédaction. La configuration proposée utilise `anthropic/claude-sonnet-5.5`. |
| `READING_MODEL` | Modèle de lecture des conversations. Sur OpenRouter, la valeur par défaut est `google/gemini-2.5-flash-lite`. |
| `WRITER_INPUT_BYTES`, `READER_INPUT_BYTES` | Budgets du dossier et des blocs. Adapter ces valeurs au contexte du modèle utilisé. |
| `MODEL_BASE_URL`, `MODEL_API_KEY` | Point de terminaison alternatif compatible avec les sorties structurées de Chat Completions et clé correspondante. |
| `HOST`, `PORT`, `PUBLIC_ORIGIN` | Variables du processus HTTP. Par défaut, écoute en boucle locale sur 2026. Pour une écoute réseau, définir l’origine publique canonique et terminer HTTPS sur le proxy. |
| `MAX_STORIES` | Nombre de générations simultanées par processus, trois par défaut. |

Sans configuration distante, le mode local utilise llama.cpp et Ministral 3 8B sur Mac Apple Silicon. `npm run model:setup` installe environ 5,2 Go de fichiers dans le répertoire ignoré `.runtime/`. [Modèle Ministral](https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512) · [llama.cpp](https://github.com/ggml-org/llama.cpp)

## Tests et livraison

`npm test` vérifie notamment le parsing des exports, les alias, les exclusions, la lecture intégrale, la synthèse des archives longues et l’isolation des requêtes. Avec Chrome installé, `npm ci` puis `npm run test:archives` vérifient la migration et la relecture des rapports après fermeture du navigateur. Les tests de CI utilisent un fournisseur simulé.

Chaque PR vers `main` exécute les tests sous Node 22 et 24, construit le conteneur et vérifie ses routes HTTP. Le contrôle agrégé `CI` est requis pour fusionner. Après fusion, GitHub Actions reteste le commit sur `main` et publie l’image testée sous `ghcr.io/julesrumeautennis-cmd/claus:<SHA du commit>`. Pour lancer cette image en local avec une clé configurée, remplacer SHA_DU_COMMIT par celui de la livraison.

```sh
docker run --rm --env-file .env -e PUBLIC_ORIGIN=http://localhost:2026 -p 127.0.0.1:2026:2026 ghcr.io/julesrumeautennis-cmd/claus:SHA_DU_COMMIT
```
