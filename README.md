# Noël 2026

Une web app en français pour transformer une conversation de famille en histoire du prochain réveillon. Chaque visiteur arrive sur une page d’accueil, lance son propre questionnaire et reçoit une fiction en quatre actes, les portraits des invités et une chute à partager.

## Preview

Ouvrir [Noël 2026 sur localhost](http://localhost:2026/). Sur cette machine, le modèle et son moteur sont déjà installés dans le dossier ignoré `.runtime/`. Pour relancer le site depuis le dépôt, utiliser Node.js 22 ou ultérieur.

```sh
npm start
```

Sur un nouveau Mac Apple Silicon avec suffisamment de mémoire pour le modèle, préparer une fois le moteur de génération. L’installation télécharge environ 5,2 Go et vérifie les empreintes SHA-256. Le dépôt Git contient l’application et le prompt. Le poids du modèle reste sur la machine de service.

```sh
npm run model:setup
npm start
```

Le premier appel de génération lance llama.cpp sur une interface privée. Le modèle se met en veille après trois minutes d’inactivité. Le visiteur utilise uniquement son navigateur. [Ministral 3 8B Instruct](https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512) · [Poids GGUF officiels](https://huggingface.co/mistralai/Ministral-3-8B-Instruct-2512-GGUF) · [llama.cpp](https://github.com/ggml-org/llama.cpp)

## Le parcours

1. **Point de départ.** Choisir WhatsApp, du texte copié ou un souvenir. L’exemple fictif de l’accueil illustre le résultat et reste indépendant des données de l’utilisateur.
2. **Conversation.** Charger jusqu’à six discussions en TXT ou ZIP, ou coller des lignes au format `Léa : Je prends l’appareil à raclette.` Le mode souvenir permet de commencer avec une anecdote. Le guide d’import est accessible sur l’écran du fichier. [Aide WhatsApp](https://faq.whatsapp.com/1180414079177245/)
3. **Invités.** Choisir les personnes présentes, associer les alias et compléter les profils par un trait ou un détail. Un invité peut être ajouté même s’il n’a jamais écrit dans le groupe.
4. **Repas.** Indiquer le menu, le lieu et un rituel familial.
5. **Ton.** Choisir complice, piquant ou tendre. « Écrire mon réveillon » déclenche la génération. Chaque scène du résultat permet de retrouver les éléments qui l’ont inspirée. Le partage et le téléchargement exportent une version lisible sans la rubrique des sources.

## Comment Claus écrit

Les fondateurs de What Brandon Thinks expliquent avoir donné une voix identifiable à leur personnage. Leur point de départ était de révéler les comportements familiers dans un groupe d’amis. La FAQ documente un parcours court, le choix de la messagerie et la vérification des noms avant le rapport. L’accueil et le questionnaire publics ont été consultés pour observer les pastilles animées, le défilement des messages, les boutons en relief et la progression question par question. Les sources consultées ne révèlent pas leur prompt interne. [Récit du fondateur sur Reddit](https://www.reddit.com/r/WhatBrandonThinks/comments/1xj9hq5/how_it_started_vs_how_its_going_i_built_brandon/) · [Histoire du produit](https://www.whatbrandonthinks.com/about) · [FAQ](https://www.whatbrandonthinks.com/faq) · [Questionnaire public](https://www.whatbrandonthinks.com/fr/setup)

Le [prompt de Claus](./prompts/claus.md) donne au narrateur une place à table et une situation d’écriture précise. Il ouvre sur un geste, fait revenir un détail de l’apéro au dessert et ajuste la force des piques au ton choisi. Le titre, le chapeau, les portraits, les quatre actes et la chute sont écrits par le modèle à chaque génération. Les scènes sont présentées comme une fiction. La présence d’un extrait établit la provenance du détail, sans valider l’événement imaginé.

## Données et architecture

- `dist/engine.js` et `dist/import.js` lisent les exports dans le navigateur. Le ZIP et le TXT d’origine restent sur l’appareil du visiteur.
- `dist/session.js` détecte les copies d’un export, prépare les auteurs et retient des extraits répartis dans le fil. Le dossier envoyé à la génération contient au plus 56 extraits de 300 caractères, avec leur provenance. Les alias et les exclusions sont appliqués avant cette transmission. Des périodes agrégées ou des surnoms différents peuvent empêcher de reconnaître un doublon.
- La liste d’invités, les extraits présélectionnés, le brouillon et le résultat sont conservés dans le `sessionStorage` de l’onglet. L’application propose un effacement explicite. Une ancienne liste locale d’invités peut être reprise au premier écran sur le même navigateur.
- `POST /api/story` traite chaque requête indépendamment. Le serveur Node valide le dossier, prépare les références et appelle le modèle. Les expressions présentes dans les messages sont des données pour le prompt. Le serveur de l’application n’écrit ni conversations ni récits en base ou dans des fichiers.
- `lib/story.mjs` contrôle les identifiants des convives et des sources, les quatre actes et la complétude des champs. Le serveur peut demander une seconde rédaction en cas de sortie structurée invalide. En cas d’indisponibilité, le visiteur conserve ses réponses et peut réessayer.
- `lib/model.mjs` gère llama.cpp ou une API de génération compatible. Une clé éphémère protège le moteur local. Les grands groupes et les longs exports sont résumés par sélection d’extraits avant l’écriture.

## Hébergement pour plusieurs visiteurs

Le serveur Node sert les fichiers publics et la route de génération. Pour une instance accessible depuis Internet, configurer son adresse publique, un domaine avec HTTPS et un processus Node durable derrière un reverse proxy. Si la machine d’hébergement ne dispose pas du moteur local, fournir une API de modèle capable de traiter `POST /chat/completions` avec `response_format.type = json_schema`. Le modèle et les éventuelles clés se configurent une seule fois côté hébergeur.

| Variable | Usage |
| --- | --- |
| `HOST` | Interface réseau de Node, par défaut `127.0.0.1`. Utiliser `0.0.0.0` derrière le proxy. |
| `PORT` | Port de l’application, par défaut `2026`. |
| `PUBLIC_ORIGIN` | Origine HTTPS canonique telle que `https://noel.exemple.fr`. Elle sert à vérifier l’origine des requêtes. |
| `MODEL_BASE_URL` | Adresse de l’API de génération, comprenant son préfixe éventuel `/v1`. Sans cette variable, le serveur utilise le modèle local. |
| `MODEL_NAME` | Nom attendu par l’API distante. |
| `MODEL_API_KEY` | Secret serveur si le fournisseur en a besoin. Le navigateur ne reçoit pas cette clé. |
| `MAX_STORIES` | Nombre de rédactions simultanées acceptées par processus. Valeur par défaut de trois. |
| `LLAMA_PORT` | Port privé de llama.cpp, par défaut `19266`. |

La configuration effectivement testée utilise le moteur local sur Mac et la preview sur le port 2026. Une configuration distante confie les extraits et le questionnaire à son fournisseur. Aucun service public n’a été déployé.

## Vérification

Lancer `npm test` pour vérifier les formats d’export, le ZIP, les alias, les exclusions, les limites de sélection, l’indépendance des dossiers et les références du rapport. Le parcours a également été vérifié en navigateur sur mobile et sur ordinateur. Les visuels de personnages sont originaux et générés avec ImageGen. [Crédits des avatars](./dist/assets/licenses/illustrations.md)
