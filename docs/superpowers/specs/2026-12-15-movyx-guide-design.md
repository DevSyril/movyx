# Movyx — conception (version « guide »)

Date : 2026-12-15 · Statut : approuvée

## Intention

Application personnelle, installable sur Windows, Linux et Android, qui sert de **point d'entrée unique**
pour tout ce que l'utilisateur veut regarder ou suivre : films, séries, émissions TV, animes/mangas,
jeux vidéo et football. Elle ne diffuse aucun contenu : elle informe (fiches, bandes-annonces,
calendriers) et **renvoie vers les plateformes légales** où le contenu est disponible.

## Objectifs

- Recherche unifiée sur tous les types de contenu.
- Fiche détaillée : synopsis, bande-annonce, et « où regarder » en France (abonnement, location, achat, gratuit) avec bouton d'ouverture de la plateforme.
- Watchlist locale : statuts *à voir / en cours / vu*, note personnelle, suivi des épisodes (séries/animes) et chapitres (mangas).
- Soirées cinéma : date/heure, invités, films candidats, vote, rappel, export `.ics` vers un agenda.
- Football : équipes suivies, calendrier, résultats.
- Accueil : tendances, sorties de la semaine, prochains matchs, prochaine soirée.

## Non-objectifs

- Aucune lecture ni téléchargement de vidéo dans l'application.
- Aucun scraping de sites de streaming ; uniquement des API publiques documentées.
- Pas de compte utilisateur ni de serveur ; pas de synchronisation automatique PC ↔ téléphone (v1).

## Anti-objectifs (échec même si « ça marche »)

- Intégrer une source non autorisée, même via une extension.
- Rendre l'appli dépendante d'un backend à héberger.
- Une UI qui ne fonctionne pas au doigt sur Android.

## Contraintes

- Tauri 2 + React 19 + TypeScript + Vite (projet déjà généré dans ce dépôt).
- Même code pour desktop et Android ; plugins Tauri compatibles mobile uniquement.
- Clés API gratuites saisies par l'utilisateur dans les Réglages (jamais dans le code).
- Attribution TMDB/JustWatch obligatoire dans l'UI (conditions d'utilisation TMDB).

## Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Tout côté frontend** : appels API via `@tauri-apps/plugin-http`, SQLite via `@tauri-apps/plugin-sql`, logique en TS | Un seul langage pour l'essentiel, itération rapide, plugins officiels compatibles Android | Peu de Rust, donc moins de contrôle bas niveau (non nécessaire ici) |
| B. Logique et API en Rust, commandes Tauri appelées par le frontend | Clés et réseau hors de la webview | Deux fois plus de code pour une appli sans secret à protéger (les clés sont celles de l'utilisateur) |
| C. PWA + coquille minimale | Le plus léger | Notifications/fichiers limités, contraire au choix « Tauri installable » |

**Retenue : A** (choix de Claude, l'utilisateur a délégué le « comment » après avoir fixé Tauri).
Le plugin HTTP contourne les restrictions CORS (football-data.org notamment).

## Sources de données

| Domaine | Source | Clé |
|---|---|---|
| Films, séries, émissions TV, « où regarder » | TMDB API v3 (`/watch/providers`, données JustWatch, région FR) | Clé gratuite TMDB |
| Animes, mangas | AniList GraphQL (`graphql.anilist.co`) | Aucune |
| Jeux vidéo | RAWG API | Clé gratuite RAWG |
| Football | football-data.org v4 (offre gratuite : grands championnats + C1) | Clé gratuite |

Chaque source est optionnelle : sans clé, la section correspondante affiche une invitation à la saisir.

## Conception

**Écrans** (navigation par onglets en bas sur mobile, barre latérale sur desktop) :
Accueil · Recherche · Watchlist · Soirées · Foot · Réglages ; plus une page Fiche (`/title/:source/:type/:id`).

**Modèle unifié** côté front : `MediaItem { source, kind (movie|tv|anime|manga|game), id, title, year, poster, overview }`,
chaque source ayant un adaptateur qui la convertit en `MediaItem`. La recherche interroge les sources en parallèle.

**Stockage local SQLite** :
- `watchlist(source, kind, id, title, poster, status, rating, progress, total, added_at, updated_at)`
- `movie_nights(id, title, starts_at, notes, chosen_item)`
- `night_guests(night_id, name)` · `night_candidates(night_id, source, kind, item_id, title, poster)`
- `night_votes(night_id, guest_name, candidate_ref)`
- `followed_teams(team_id, name, crest)`
- Réglages (clés API, région) via `@tauri-apps/plugin-store`.

**Soirées** : le vote est saisi dans l'appli par l'organisateur pour chaque invité (pas de serveur, donc pas de vote à distance en v1).
Le film gagnant est mis en avant. Export `.ics` via les plugins dialog/fs. Rappel : notification système
(`@tauri-apps/plugin-notification`) déclenchée quand l'appli est ouverte à l'approche de la soirée ; notification programmée sur Android si le plugin le permet.

**Bibliothèques front** : react-router, TanStack Query (cache, chargement), CSS maison (variables, thème sombre) sans framework UI lourd.

**Tests** : Vitest pour les adaptateurs API (réponses factices) et la logique watchlist/vote.

## Laissé au développeur

- Détail visuel (palette, typographie), dans un thème sombre type « salle de cinéma ».
- Pagination et mise en cache (durées de TanStack Query).
- Initialisation Android (`tauri android init`) et prérequis SDK/NDK, en fin de parcours.
