# Movyx

Application personnelle (Windows, Linux, Android) pour suivre ce que je veux regarder :
films, séries, émissions TV, animes, mangas, jeux vidéo et football.

Movyx est un **guide** : il ne lit et ne télécharge aucune vidéo. Il affiche les fiches, les
bandes-annonces et **où regarder légalement** (abonnement, gratuit, location, achat), puis ouvre
la plateforme concernée.

## Fonctionnalités

- **Recherche** unique sur films, séries, animes, mangas et jeux.
- **Fiche** : synopsis, genres, bande-annonce, « Où regarder » dans ton pays.
- **Watchlist** : À voir / En cours / Vu, note sur 10, suivi des épisodes et chapitres.
- **Soirées ciné** : date, invités, films proposés, votes, film choisi, export `.ics` vers l'agenda
  (avec alarme 1 h avant), rappel par notification quand l'appli est ouverte.
- **Foot** : équipes suivies, prochains matchs et derniers résultats.
- **Accueil** : prochaine soirée, en cours, tendances, sorties, animes du moment, prochains matchs.

Toutes les données restent sur l'appareil (SQLite + fichier de réglages). Pas de compte, pas de serveur.

## Clés API (gratuites)

À saisir dans **Réglages** :

| Service | Sert à | Obtenir la clé |
|---|---|---|
| TMDB | Films, séries, émissions, « où regarder » (données JustWatch) | https://www.themoviedb.org/settings/api (clé API v3) |
| RAWG | Jeux vidéo | https://rawg.io/apidocs |
| football-data.org | Foot (Ligue 1, PL, Liga, Serie A, Bundesliga, C1) | https://www.football-data.org/client/register |

AniList (animes, mangas) ne demande pas de clé. Sans clé, la section concernée affiche simplement
un lien vers les Réglages.

## Développement

Prérequis : Node 20+, pnpm, Rust stable, et les [prérequis Tauri](https://v2.tauri.app/start/prerequisites/)
de ton système.

```bash
pnpm install
pnpm tauri dev      # lance l'appli en mode développement
pnpm test           # tests unitaires (Vitest)
```

## Construire les paquets

### Linux

```bash
pnpm tauri build --bundles deb,appimage
# → src-tauri/target/release/bundle/deb/*.deb et appimage/*.AppImage
```

### Windows

Le `.msi` / `.exe` se construit **sur Windows** (pas de compilation croisée depuis Linux) :

```powershell
pnpm install
pnpm tauri build
# → src-tauri\target\release\bundle\msi\*.msi et nsis\*-setup.exe
```

Alternative sans PC Windows : un workflow GitHub Actions avec
[`tauri-apps/tauri-action`](https://github.com/tauri-apps/tauri-action) sur `windows-latest`.

### Android

Prérequis : JDK 17, Android Studio (SDK + NDK), puis :

```bash
export JAVA_HOME=/chemin/vers/jdk-17
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/<version>
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android

pnpm tauri android init
pnpm tauri android build --apk
# → src-tauri/gen/android/app/build/outputs/apk/universal/release/*.apk
```

Après `android init`, vérifier que `src-tauri/gen/android/app/src/main/AndroidManifest.xml`
contient `android.permission.INTERNET` et `android.permission.POST_NOTIFICATIONS`.
L'APK release doit être signé pour s'installer (voir
[la doc Tauri sur la signature Android](https://v2.tauri.app/distribute/sign/android/)).

## Sources et mentions

Données fournies par TMDB (disponibilités : JustWatch), AniList, RAWG et football-data.org.
Movyx n'est ni approuvé ni certifié par ces services.
