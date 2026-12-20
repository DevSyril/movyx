// Correspondances forcées TMDB → newsid french-stream.net, prioritaires sur la
// recherche automatique par tag. À remplir seulement si celle-ci se trompe.
// Clé : `movie:<tmdb>` ou `tv:<tmdb>:<saison>` (une fiche par saison).
// Exemple : { "tv:1396:1": "9561" } pour la saison 1 de Breaking Bad.

export const frenchstreamTmdbMap: Record<string, string> = {};
