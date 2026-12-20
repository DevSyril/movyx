# Scénario de lecture : de l'accueil au flux vidéo

Reconstitution à partir de trois captures HAR du 19/12/2026 (Firefox 146).
Les jetons, signatures et codes de vidéos sont remplacés par des `<…>`.

**Niveaux de preuve**

- **Observé** : la requête et sa réponse figurent dans un HAR.
- **Lu dans le code** : le JavaScript capturé le prévoit, mais la requête n'a pas eu lieu.
- **Hypothèse** : déduction non vérifiée.

## 1. Vue d'ensemble

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant S as french-stream.net
    participant H as Hébergeur (page embed)
    participant V as Serveur vidéo

    U->>S: Ouvre l'accueil
    S-->>U: HTML avec les cartes + bandeaux JSON
    U->>S: Ouvre la fiche (?newsid=ID)
    S-->>U: HTML sans lien vidéo
    U->>S: Demande le catalogue d'épisodes
    S-->>U: JSON langue / épisode / hébergeur
    Note over U: Le JS choisit langue, épisode et hébergeur
    U->>H: iframe.src = page embed + paramètres
    H-->>U: HTML du lecteur + URL de flux signée
    U->>V: master.m3u8 (signature + expiration)
    V-->>U: Qualités et pistes disponibles
    U->>V: Playlists puis segments .ts
    V-->>U: Vidéo et audio
```

## 2. Chronologie

La navigation de l'accueil et celle de la fiche viennent de deux captures différentes. L'enchaînement entre les deux est donc reconstitué.

| Heure (UTC) | Étape | Réponse | Preuve |
|---|---|---|---|
| 16:30:12 | Page d'accueil | HTML, cartes incluses | Observé |
| 16:30:15 | `fss_topslider.php?cat=…&from=0&limit=15` | JSON des bandeaux | Observé |
| – | `POST custom.php` (onglets, suite des listes) | HTML de cartes | Lu dans le code |
| 16:35:05 | Fiche `index.php?newsid=<ID>` | HTML sans lien vidéo | Observé |
| 16:35:08 | Catalogue d'épisodes | JSON | Observé |
| 16:35:09 | `get_seasons.php`, `cast.php` | Autres saisons, distribution | Observé |
| 16:35:10 | Page embed Vidzy dans l'iframe | HTML du lecteur | Observé |
| 16:35:12 | `master.m3u8` | Pistes disponibles | Observé |
| 16:35:13 | Playlist vidéo | 451 segments | Observé |
| 16:35:14 | Playlist audio, premiers segments | `video/mp2t` | Observé |

## 3. Le maillon manquant : le catalogue d'épisodes

La fiche ne contient aucun lien vidéo. Elle fournit l'identifiant de la série dans `<div id="serie-data" data-newsid="<ID>">`. Le script `serie-player13.js` s'en sert pour charger `/static/series/<ID>.js`, qui est du JSON malgré son extension.

```json
{
  "vf": {
    "1": {
      "premium": "<url embed>",
      "vidzy": "<url embed>",
      "uqload": "<url embed>",
      "netu": "<url embed>",
      "voe": "<url embed>"
    }
  },
  "vostfr": { "1": { "…": "…" } },
  "vo": {},
  "info": {
    "1": { "title": "…", "synopsis": "…", "poster": "…" }
  }
}
```

La clé d'accès est donc : **langue → numéro d'épisode → hébergeur**.

Dans la série observée :

- 10 épisodes en VF, 9 en VOSTFR, aucun en VO ;
- Uqload est absent des épisodes 2 à 6 en VOSTFR ;
- la réponse est déclarée valable 4 h en cache (`max-age=14400`).

## 4. Le choix de la langue

- Chaque langue pointe vers un **fichier vidéo distinct**. Aucun lien n'est commun à la VF et à la VOSTFR.
- Pour prendre le premier épisode disponible, le code cherche en `vf`, puis `vostfr`, puis `vo`.
- Chaque ligne d'épisode porte sa langue : `.episode-row[data-type="vostfr"][data-num="3"]`.
- Dans le flux Vidzy, la piste audio est déclarée `LANGUAGE="und"` (indéterminée).

## 5. Le déclenchement de la lecture

1. `loadEpisode(type, num)` lit l'entrée du catalogue.
2. Il retient le premier hébergeur disponible : Vidzy, Mov, Uqload, Voe, puis Netu. Un choix manuel est prioritaire.
3. `changePlayer(hébergeur)` complète l'URL et l'affecte à l'iframe `#seriePlayer`.

| Paramètre | Condition | Effet |
|---|---|---|
| `autoplay=1&autostart=1&play=1` | Lecture automatique demandée | Démarre la vidéo |
| `autoplay=no&autostart=0&play=0` | Sinon | Attend un clic |
| `mute=1` | Lecture automatique et son désactivé | Démarre sans le son |
| `nosub=1` | Langue autre que VOSTFR | Désactive les sous-titres |

Pour Uqload uniquement, l'iframe reçoit `referrerPolicy = "no-referrer"` : l'hébergeur ne voit pas le site d'origine par le `Referer`.

## 6. De l'iframe à la vidéo

| | Uqload | Vidzy |
|---|---|---|
| Lecteur | JWPlayer 8 | Video.js |
| URL du flux dans la page | Obfusquée | En clair |
| Signature | `t` (très probable) | `s` |
| Expiration | `s` (début) + `e` (durée) | `e` (date de fin) |
| Validité | 4 h (très probable) | 4 h |
| Qualités | 360p, 720p, 1080p | 1696×720 |
| Audio et vidéo | Même segment | Segments séparés |
| URL des segments | Absolues, déjà signées | Relatives, signées par le JS |

Enchaînement commun : `master.m3u8` → playlist de la piste choisie → segments `.ts` au fil de la lecture.

## 7. Échanges pendant la lecture

| Échange | Rôle | Preuve |
|---|---|---|
| `postMessage` (`play`, `timeupdate`…) | Le lecteur informe la page de sa progression | Lu dans le code |
| `progress-track.php?action=get` | Position de reprise | Observé, réponse `403` |
| `intro-markers.php` | Début et fin des génériques | Observé |
| `library-guest.php` | Marque la fiche comme vue | Observé |

## 8. Ce qui reste à vérifier

- **Films** : seule une série a été capturée. Un commentaire du code suggère que les iframes sont déjà dans le HTML de la fiche.
- **Changement de langue en cours de lecture** : lu dans le code, non capturé.
- **Reprise de lecture** : non observable, à cause du `403`.
- **Contrôles côté serveur** (IP, `Referer`, signature expirée) : aucune requête vidéo refusée dans les captures.
