# Sélecteur de langue audio — conception

**But :** regarder en VF (ou ES/DE/HI) sans connaître les serveurs de Vidy.

**Comportement**
- Sélecteur dans le panneau du lecteur (au-dessus des épisodes) et sur la couverture. Choix mémorisé, VO par défaut.
- Changement pendant la lecture : loader, rechargement du lecteur à la même position. Le loader part au premier flux, ou après 20 s.
- Langue absente : Vidy repasse seul en VO ; Movyx l'indique.
- Téléchargement dans la langue choisie ; refusé avec un message si elle n'existe pas.
- Masqué pour les animes, les autres sources, les copies hors ligne et le navigateur.

**Approches**
1. *Retenue* — langue passée dans le fragment de l'URL (`#movyx-lang=fr`, jamais envoyé au serveur) ; un script injecté règle `vidy-favorite-provider` avant le démarrage du lecteur.
2. Paramètre d'URL Vidy : n'existe pas.
3. Simuler des clics dans le menu des serveurs : casse au moindre changement d'interface.

**Dépendances internes de Vidy** (peuvent changer) : la clé `vidy-favorite-provider`, les noms de serveurs (PARIS, CANCUN, MUNICH/BERLIN, DELHI) et les requêtes `/<serveur>/sources`.
Tout est dans `src-tauri/src/player_language.js` et `src/lib/audioLanguage.ts`.
