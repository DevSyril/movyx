import { Link } from "react-router";
import type { Source } from "../media/types";
import type { FetchErrorKind } from "../lib/http";

export const SOURCE_LABEL: Record<Source, string> = {
  tmdb: "TMDB",
  anilist: "AniList",
  rawg: "RAWG",
  football: "football-data.org",
  movySx: "movy.sx",
  animeSama: "anime-sama.tv",
  frenchStream: "french-stream.net",
};

export function KeyMissing({ source, invalid = false }: { source: Source; invalid?: boolean }) {
  const label = SOURCE_LABEL[source];
  return (
    <div className={"notice" + (invalid ? " notice--error" : "")} role="status">
      {invalid ? `Clé ${label} invalide. ` : `Ajoute ta clé ${label} dans les Réglages. `}
      <Link to="/settings">Ouvrir les Réglages</Link>
    </div>
  );
}

const ERROR_TEXT: Record<FetchErrorKind, string> = {
  "rate-limit": "Limite gratuite atteinte, réessaie dans une minute.",
  "not-found": "Introuvable : ce titre n'existe plus chez le fournisseur.",
  network: "Impossible de joindre le service. Vérifie ta connexion.",
};

export function SourceError({ kind, onRetry }: { kind: FetchErrorKind; onRetry?: () => void }) {
  return (
    <div className="notice notice--error row" role="alert">
      <span>{ERROR_TEXT[kind]}</span>
      {onRetry && kind !== "not-found" && (
        <button className="btn" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}
