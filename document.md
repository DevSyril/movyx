# Audit externe de movy.sx

**Date des observations :** 18 décembre 2026
**Périmètre :** pages publiques uniquement, sans compte, sans accès au code ni au back-office
**Version affichée par le site :** v0.2.5

## 1. À lire avant de répondre à l'appel

| Constat | Où |
|---|---|
| Le titre du site promet de regarder films et séries gratuitement | Titre de l'accueil |
| Des films très récents (*Avengers: Doomsday*, *Dune: Part Three*) ont un bouton « Play » et un badge « Recently added » | Accueil, `/browse/movie` |
| Des rangées mettent en avant les catalogues de Netflix, Prime Video, HBO Max, Disney+, Apple TV, Paramount+ et Hulu | Accueil |
| Les conditions indiquent que Movy ne vérifie pas les licences des contenus tiers | `/legal/terms` |
| L'aide explique que les nouveautés manquent tant que rien n'est apparu sur les sources publiques consultées | `/help` |
| Un bouton « Download » figure sur une fiche de film | `/movie/157336` |
| Aucune société, adresse ni juridiction n'a été trouvée | Conditions, confidentialité, DMCA |
| Le site est financé par la publicité | `/help` |


## 2. Méthode et niveau de preuve

Pages visitées dans un navigateur (largeurs d'environ 1040 px et 500 px), complétées par une extraction automatique du texte et des métadonnées.

- **Observé** : vu directement sur le site.
- **Déduit** : interprétation plausible, non confirmée.
- **Inconnu** : impossible à établir de l'extérieur.

Non fait, volontairement : lancer un film, télécharger, créer un compte, chercher l'origine des flux, tester la sécurité.

## 3. Ce qu'est le produit

Movy se décrit comme un catalogue et un lecteur : il affiche titres, visuels et fiches, puis dirige le navigateur vers des sources tierces. L'interface observée est en anglais.

**Fonctions annoncées ou visibles**

| Fonction | Sans compte | Détail |
|---|---|---|
| Parcourir et filtrer le catalogue | Oui | Genres, années, pays, tri |
| Fiches film et série | Oui | Note, votes, casting, recommandations |
| Historique et watchlist | Entrées visibles dans le menu | Enregistrés par profil avec un compte, jusqu'à 1 000 éléments chacun |
| Profils | Non | 4 maximum par compte, PIN disponible |
| Watch Party | Non | Salon public ou privé, chat, lecture pilotée par le propriétaire |
| « For You » | Non | Part des genres choisis à la création du profil |
| Publicité | Oui | Interrupteur « Show ads » dans le menu du compte |

## 4. Architecture de l'information

```mermaid
flowchart TD
  A["Accueil /"] --> B["/browse/movie"]
  A --> C["/browse/tv"]
  A --> D["/browse/anime"]
  A --> E["Recherche (bouton)"]
  A --> F["Menu compte"]
  B --> G["/movie/{id}"]
  C --> H["/tv/{id}"]
  A --> G
  A --> H
  F --> I["Historique, Watchlist, Watch Party"]
  F --> J["Login / Sign up"]
  A --> K["Pied de page"]
  K --> L["/help"]
  K --> M["/legal/terms, privacy, dmca"]
  K --> N["API : vidy.st"]
```

| Route | Rôle | Constat |
|---|---|---|
| `/` | Accueil | Carrousel de 5 titres, puis rangées |
| `/browse/movie` | Catalogue films | Tendances, puis grille filtrable |
| `/browse/tv`, `/browse/anime` | Catalogues | Liens relevés, pages non ouvertes |
| `?genres=action` | Filtre par genre | Filtre porté par l'URL, donc partageable |
| `/movie/{id}`, `/tv/{id}` | Fiches | Identifiant numérique, pas de titre dans l'URL |
| `?play=true` | Lecture directe | Lien du bouton « Play » de l'accueil, non suivi |
| `/watchparty` | Visionnage à plusieurs | Renvoie à l'accueil sans compte |
| `/anime` | Aucun | Page d'erreur, pourtant listée dans le sitemap |

**Rangées de l'accueil :** Top 10, séries en cours et à venir, tendances de la semaine, sélection par plateforme, mieux notés, genres populaires. « Continue watching » et « Watchlist » apparaissent aussi dans le texte extrait.

## 5. Fonctionnement technique

| Sujet | Constat | Niveau |
|---|---|---|
| Métadonnées | TMDB et AniList cités dans les conditions | Observé |
| Identifiants des fiches | Probablement ceux de TMDB | Déduit |
| Images | Servies depuis le domaine, en WebP, avec largeur, hauteur, qualité et point focal dans l'URL : service de redimensionnement probable | Déduit |
| Bandes-annonces | Lecteur YouTube en iframe sur la fiche film | Observé |
| Vidéo | Flux servis par des hôtes tiers, auxquels le navigateur se connecte directement | Déclaré par le site |
| `vidy.st` | Lecteur intégrable par iframe, à partir d'un identifiant TMDB ou AniList ; lié depuis le menu « API » | Observé |
| Lien entre Movy et Vidy | Même exploitant ou partenaire | Inconnu |
| Connexion | E-mail et mot de passe, ou OAuth (fournisseur non nommé) | Déclaré par le site |
| Chargement | Contenu injecté progressivement, avec squelettes | Observé |
| Framework, hébergeur, CDN, base de données | Aucun indice fiable recueilli | Inconnu |
| Mesure d'audience, régie | Non identifiées | Inconnu |

Les en-têtes HTTP et le code des scripts n'ont pas pu être examinés. L'extension Wappalyzer ou l'onglet Réseau du navigateur peuvent combler une partie de ces inconnues.

### Référencement

- Titre, description, Open Graph, Twitter Card et URL canonique sont présents.
- `robots.txt` exclut les URL de lecture et les sous-pages de séries.
- Le sitemap ne contient que 5 URL : aucune fiche n'y figure. `/anime` y mène à une erreur et `/watchparty` renvoie à l'accueil.
- Aucune donnée structurée JSON-LD relevée sur la fiche série testée.

### Données personnelles

L'aide indique que Movy conserve e-mail, nom d'utilisateur, mot de passe chiffré, historique, watchlist et sessions d'appareils avec IP et localisation. Dans la politique de confidentialité, nous n'avons relevé ni les cookies, ni la mesure d'audience, ni la durée de conservation. À confirmer par une lecture intégrale.

## 6. Analyse de l'interface

### Impression générale

Interface sombre, immersive et soignée, dont le but se comprend immédiatement. Sa limite principale est l'identité : logo « M » rouge, fond presque noir, badges « Top 10 » et structure en rangées rappellent fortement Netflix.

### Langage visuel

| Élément | Constat |
|---|---|
| Couleurs | Fond presque noir, texte blanc et gris, rouge vif en accent |
| Typographie | Sans-serif de type Inter, titres très grands et gras |
| Navigation | Barre flottante en haut sur grand écran, dock d'icônes en bas sur mobile |
| Cartes | Affiches verticales dans les rangées, vignettes horizontales dans la grille |
| Boutons | Action principale blanche, actions secondaires grises |

### Points forts

- Hiérarchie claire dans le hero : titre, classement, métadonnées, résumé, actions.
- Un bouton de pause est prévu pour le carrousel.
- Navigation mobile placée à portée de pouce.
- Page d'erreur et page d'aide cohérentes avec l'univers du site.
- Boutons, onglets et régions du carrousel nommés pour les lecteurs d'écran.

### Points faibles

| Constat | Effet | Gravité |
|---|---|---|
| Watch Party renvoie à l'accueil sans explication | L'utilisateur ne sait pas qu'un compte est requis | Élevée |
| Identité très proche de Netflix | Confusion et risque sur la marque | Élevée |
| La barre principale disparaît sur les fiches, remplacée par Retour et Accueil | Recherche et catégories moins accessibles | Moyenne |
| Les icônes du dock mobile n'ont pas de libellé visible | Films, séries et anime se distinguent mal | Moyenne |
| Le logo et le dock recouvrent le texte au défilement sur mobile | Lecture gênée | Moyenne |
| « API », destiné aux développeurs, figure dans le menu grand public | Bruit dans la navigation | Moyenne |
| Les genres films et séries sont mélangés dans une même rangée | « Action » et « Action & Adventure » se côtoient sans explication | Moyenne |
| Des boutons sont imbriqués dans des liens (« Play », « More info ») | Structure HTML invalide, navigation au clavier perturbée | Moyenne |
| L'intitulé de la rangée de tendances varie (« This Week » ou « in United States ») | Critère de sélection peu clair | Faible |
| Le titre du hero passe du texte au logo après chargement | Léger saut visuel | Faible |

### Non évalué

Contrastes mesurés, parcours complet au clavier, performances (Core Web Vitals), recherche, formulaires de connexion, lecteur vidéo, expérience avec compte.

## Sources

- [Accueil](https://www.movy.sx/), [catalogue films](https://www.movy.sx/browse/movie), [fiche film](https://www.movy.sx/movie/157336), [fiche série](https://www.movy.sx/tv/60059)
- [Aide](https://www.movy.sx/help), [conditions](https://www.movy.sx/legal/terms), [confidentialité](https://www.movy.sx/legal/privacy), [DMCA](https://www.movy.sx/legal/dmca)
- [robots.txt](https://movy.sx/robots.txt), [sitemap.xml](https://movy.sx/sitemap.xml), [Vidy](https://www.vidy.st/)
