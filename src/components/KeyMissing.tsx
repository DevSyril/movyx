import { Link } from "react-router";
import type { Source } from "../media/types";

export const SOURCE_LABEL: Record<Source, string> = {
  tmdb: "TMDB",
  anilist: "AniList",
  rawg: "RAWG",
  football: "football-data.org",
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

export function SourceError({ kind, onRetry }: { kind: "network" | "rate-limit"; onRetry?: () => void }) {
  return (
    <div className="notice notice--error row" role="alert">
      <span>
        {kind === "rate-limit"
          ? "Limite gratuite atteinte, réessaie dans une minute."
          : "Impossible de joindre le service. Vérifie ta connexion."}
      </span>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}
