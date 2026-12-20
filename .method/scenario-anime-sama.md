# Scénario de lecture : anime-sama.tv

Reconstitution à partir de deux captures HAR du 20/12/2026 : la page d'accueil (87 requêtes) et la page *Black Clover*, saison 2, VOSTFR (142 requêtes).
Le passage de l'accueil à la page d'épisodes est reconstitué : il n'a pas été enregistré d'un seul tenant.
Aucune requête n'a été renvoyée au site. Les jetons, signatures et codes de vidéos sont remplacés par des `<…>`.

**Niveaux de preuve**

- **Observé** : la requête et sa réponse figurent dans le HAR.
- **Lu dans le code** : prévu par le HTML ou le JavaScript capturé, mais non déclenché.
- **Hypothèse** : déduction non vérifiée.

## 1. Vue d'ensemble

```mermaid
sequenceDiagram
    participant U as Navigateur
    participant S as anime-sama.tv
    participant H as ansembed.net (Vidmoly)
    participant V as Serveur vidéo

    U->>S: Page d'accueil
    S-->>U: HTML avec toutes les cartes
    U->>S: Page œuvre / saison / langue
    S-->>U: HTML + numéros de liens + jeton de page
    Note over U: Le JS choisit lecteur et épisode
    U->>S: api/lien.php (jeton + numéro)
    S-->>U: Adresse de la page embed
    U->>H: iframe.src = page embed
    H-->>U: Lecteur + URL de flux signée
    U->>V: master.m3u8
    V-->>U: Qualités disponibles
    U->>V: Playlist 480p puis segments .ts
    V-->>U: Vidéo et audio
```

## 2. Chronologie de la page d'épisodes

| Heure (UTC) | Étape | Réponse | Preuve |
|---|---|---|---|
| 06:51:57 | Page `…/saison2/vostfr`, en venant de `…/saison2/va/` | `301` vers la même URL avec `/` final | Observé |
| 06:51:57 | Page `…/saison2/vostfr/` | HTML, 57 Ko | Observé |
| 06:51:58 | `videos.js`, `lecteur.js` | Logique des épisodes et du lecteur | Observé |
| 06:51:59 | `api/get-data.php` | `{"logged_in":false,…}` | Observé |
| 06:52:00 | Scripts de vérification Cloudflare | Contrôle en arrière-plan | Observé |
| 06:52:01 | `api/lien.php` | Adresse de la page embed | Observé |
| 06:52:04 | Page embed dans l'iframe | HTML du lecteur | Observé |
| 06:52:07 | `master.m3u8` | 1080p et 480p | Observé |
| 06:52:08 | Playlist 480p | 144 segments, 23 min 50 | Observé |
| 06:52:08 | Segments 1 à 3 | Préchargement | Observé |
| 06:52:23 | Premiers signaux de visionnage | Lecture démarrée | Hypothèse |
| 06:52:30 | Segments 4 à 6, un toutes les 10 s | `video/mp2t` | Observé |

## 3. Trouver l'œuvre, la saison et la langue

### L'accueil (observé)

`GET /` renvoie environ 577 Ko de HTML, avec 258 cartes déjà incluses. Aucun appel d'API ne sert à charger ces listes.

| Section | Cartes |
|---|---|
| Planning du lundi au dimanche (`containerLundi`…) | 99 |
| Derniers épisodes (`containerAjoutsAnimes`) | 30 |
| Derniers scans (`containerAjoutsScans`) | 30 |
| Sorties (`containerSorties`) | 30 |
| Classiques (`containerClassiques`) | 32 |
| Pépites (`containerPepites`) | 37 |

Chaque carte porte ses informations :

```html
<div class="as-carte as-carte-anime" data-url="/catalogue/<œuvre>/" data-nom="<titre>" data-img="<affiche>">
  <a class="as-carte-lien" href="/catalogue/<œuvre>/<saison>/<langue>/">
```

Beaucoup de cartes mènent donc **directement à la bonne saison et à la bonne langue**. Les affiches sont servies par jsDelivr, depuis un dépôt GitHub.

### La recherche (lue dans le code)

```http
POST /template-php/defaut/fetch.php
query=<texte>
```

- Elle part 180 ms après la dernière frappe, à partir de 2 caractères.
- Une nouvelle frappe annule la requête précédente.
- La réponse est du HTML inséré tel quel, gardé en mémoire dans la page.
- Entrée ouvre le résultat choisi, ou le premier.

### La reprise (observée)

```http
POST /api/avancement.php
{"items":[{"u":"/catalogue/<œuvre>/<saison>/<langue>/","n":"Episode 1"}]}
→ {"av":[{"r":11,"nv":true}]}
```

`r` est le nombre d'épisodes restants et `nv` signale une sortie récente. L'historique envoyé vient du navigateur : le visiteur n'était pas connecté.

### L'adresse d'une page d'épisodes

Tout y figure :

```
/catalogue/<œuvre>/<saison>/<langue>/
```

La page liste elle-même les variantes disponibles :

- **Saisons** : `saison1`, `saison1hs` (sans fillers), `saison2`, `film`, `kai`, ainsi que des scans.
- **Langues** : `languesDispo = ["vostfr","vf","va"]` pour cette saison.

Changer de langue, c'est **changer de page**. Le code connaît aussi `vf1`, `vf2`, `vj`, `vcn`, `vqc`, `vkr` et `var`.

## 4. La liste des épisodes

Elle est directement dans le HTML. Chaque tableau correspond à un lecteur et chaque position à un épisode :

```js
var eps1 = ["lien:<n°>", "lien:<n°>", …];   // lecteur 1, épisodes 1 à 12
var eps2 = ["lien:<n°>", …];                // lecteur 2
var epsMeta = { "<n°>": ["<hébergeur>"] };  // 2e valeur = vidéo supprimée
var epsJeton = "<page>.<expiration>.<signature>";
```

La clé d'accès est donc : **lecteur → épisode → numéro de lien**.

| Tableau | Hébergeur | Épisodes |
|---|---|---|
| `eps1` | Vidmoly (`ansembed.net`) | 12 |
| `eps2` | VOE (plusieurs domaines) | 12, dont l'épisode 3 marqué supprimé |
| `eps3` | Uqload | 12 |
| `eps4` | Earnvids | 12 |
| `eps5` | Sendvid, marqué hors service | 4 |

## 5. Le maillon central : `api/lien.php`

La page ne contient plus l'adresse des vidéos. Le navigateur la demande au moment de regarder :

```http
GET /api/lien.php?j=<jeton de page>&l=<numéro de lien>
→ {"u":"https://<hébergeur>/embed-<code>.html"}
```

- Le jeton est créé avec la page. Le code prévoit un rechargement de la page quand il expire.
- L'expiration inscrite dans le jeton observé tombe environ 24 h après la visite.
- Une adresse déjà reçue est gardée en mémoire.
- En cas d'échec, deux nouvelles tentatives ont lieu, après 1 s puis 3 s.
- La réponse interdit la mise en cache (`private, no-store`).

Ce mécanisme, ajouté le 12/11/2026 d'après les commentaires, empêche de lire toutes les adresses d'un coup dans la page.

## 6. Le déclenchement de la lecture

1. La page reprend le dernier épisode enregistré dans `localStorage`, ou le premier à défaut.
2. Elle prend l'entrée du tableau correspondant au lecteur choisi (`eps1` par défaut).
3. Elle demande l'adresse à `lien.php`.
4. Elle remplace l'iframe `#playerDF` par une copie neuve, puis définit son `src`.

Aucun paramètre de langue, d'épisode ou de lecture automatique n'est ajouté à l'adresse.

## 7. De l'iframe à la vidéo

La page embed utilise JWPlayer 8.36.4. L'adresse du flux y figure en clair :

```http
GET https://<serveur>/hls2/<dossier>/<code>_,n,l,.urlset/master.m3u8
    ?t=<signature>&s=<début>&e=43200&v=&srv=<serveur>&i=0.4&sp=0&asn=<réseau>
```

| Paramètre | Signification | Certitude |
|---|---|---|
| `t` | Signature | Très probable |
| `s` | Heure de génération | Vérifié |
| `e` | Validité : 43 200 s, soit 12 h | Très probable |
| `srv` | Serveur d'origine de la vidéo | Très probable |
| `asn` | Numéro du réseau (fournisseur d'accès) du visiteur | Très probable |
| `i`, `sp` | Restriction par IP, limite de vitesse | Hypothèse |

Qualités : 1080p (`n`) et 480p (`l`). Seul le 480p a été lu. Les playlists ne déclarent aucun chiffrement.

## 8. Comparaison avec french-stream.net

| | french-stream.net (série) | anime-sama.tv |
|---|---|---|
| Liste des épisodes | JSON chargé à part | Dans le HTML |
| Adresse de l'hébergeur | Donnée directement | Demandée un épisode à la fois |
| Protection | Aucune observée sur le catalogue | Jeton de page + Cloudflare |
| Langue | Clé du JSON | Dossier dans l'URL |
| Changement de langue | Sans changer de page | Nouvelle page |
| Hébergeur observé | Vidzy | Vidmoly |
| Validité du flux | 4 h | 12 h |

## 9. Ce qui reste à vérifier

- **Recherche** : le format exact des résultats n'est pas connu, car aucune recherche n'a été lancée.
- **Pages `/catalogue`, `/planning`, `/nouveautes` et fiches d'œuvre** : liens visibles, pages non ouvertes. Les filtres et la pagination restent inconnus.
- **Autres lecteurs** (VOE, Uqload, Earnvids) : déclarés dans la page, mais non lancés.
- **Utilisateur connecté** : la synchronisation de l'historique n'est pas observable ici.
- **Contrôles côté serveur** (jeton expiré, IP, réseau) : aucun refus dans la capture.
