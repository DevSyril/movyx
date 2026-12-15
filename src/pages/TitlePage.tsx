import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useSettings } from "../lib/settings";
import { detailsTmdb } from "../media/tmdb";
import { detailsAnilist } from "../media/anilist";
import { detailsRawg } from "../media/rawg";
import { KIND_LABEL, type MediaDetails, type MediaKind, type Provider, type Source } from "../media/types";
import { errorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { ExternalLink, openExternal } from "../components/ExternalLink";
import { Icon } from "../components/Icon";
import { WatchlistButton } from "../components/WatchlistButton";
import { watchTotal } from "../watchlist/progress";

const GROUPS: { label: string; types: Provider["type"][] }[] = [
  { label: "Abonnement", types: ["flatrate"] },
  { label: "Gratuit", types: ["free", "ads"] },
  { label: "Location", types: ["rent"] },
  { label: "Achat", types: ["buy"] },
];

function keyFor(source: Source, s: { tmdbKey: string; rawgKey: string }) {
  if (source === "tmdb") return s.tmdbKey;
  if (source === "rawg") return s.rawgKey;
  return "none-needed";
}

function WhereToWatch({ d }: { d: MediaDetails }) {
  if (d.providers.length === 0) {
    return (
      <p className="muted">
        {d.kind === "game"
          ? "Aucune boutique référencée pour ce jeu."
          : "Pas disponible en streaming en France pour le moment."}
      </p>
    );
  }
  return (
    <div className="stack">
      {GROUPS.map((g) => {
        const list = d.providers.filter((p) => g.types.includes(p.type));
        if (list.length === 0) return null;
        return (
          <div key={g.label}>
            <h3 className="muted" style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {g.label}
            </h3>
            <div className="row">
              {list.map((p) => {
                const href = p.url ?? d.providersLink;
                const content = (
                  <>
                    {p.logo && <img src={p.logo} alt="" width={28} height={28} style={{ borderRadius: 6 }} />}
                    {p.name}
                  </>
                );
                return href ? (
                  <ExternalLink key={p.name} href={href} className="btn">
                    {content}
                  </ExternalLink>
                ) : (
                  <span key={p.name} className="btn" style={{ cursor: "default" }}>
                    {content}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
      {d.providersLink && (
        <ExternalLink href={d.providersLink} className="muted">
          Voir toutes les offres
        </ExternalLink>
      )}
    </div>
  );
}

export function TitlePage() {
  const params = useParams();
  const source = params.source as Source;
  const kind = params.kind as MediaKind;
  const id = params.id ?? "";
  const { settings } = useSettings();
  const key = settings ? keyFor(source, settings) : "";

  const { data: d, error, isLoading, refetch } = useQuery({
    queryKey: ["details", source, kind, id, key, settings?.region],
    enabled: !!settings && !!key,
    queryFn: () => {
      if (source === "tmdb") return detailsTmdb(kind as "movie" | "tv", id, key, settings!.region);
      if (source === "anilist") return detailsAnilist(id);
      return detailsRawg(id, key);
    },
  });

  if (settings && !key) return <section className="page"><KeyMissing source={source} /></section>;
  if (error) {
    const k = errorKind(error);
    return (
      <section className="page">
        {k === "invalid-key" ? <KeyMissing source={source} invalid /> : <SourceError kind={k} onRetry={() => refetch()} />}
      </section>
    );
  }
  if (isLoading || !d) return <section className="page"><p className="muted">Chargement…</p></section>;

  return (
    <section className="page">
      <div className="title-hero">
        <div className="card__poster title-hero__poster">
          {d.poster ? <img src={d.poster} alt="" /> : <span>{KIND_LABEL[d.kind]}</span>}
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <div>
            <span className="badge">{KIND_LABEL[d.kind]}</span>
            <h1 style={{ marginTop: 8 }}>
              {d.title} {d.year && <span className="muted" style={{ fontWeight: 400 }}>({d.year})</span>}
            </h1>
            {d.genres.length > 0 && <p className="muted">{d.genres.join(" · ")}</p>}
            {d.totalUnits != null && (
              <p className="muted">
                {d.totalUnits} {d.kind === "manga" ? "chapitres" : "épisodes"}
                {d.ongoing && " (en cours)"}
              </p>
            )}
          </div>
          <div className="row">
            <WatchlistButton item={d} total={watchTotal(d)} />
            {d.trailerUrl && (
              <button className="btn" onClick={() => openExternal(d.trailerUrl!)}>
                <Icon name="play" size={18} /> Bande-annonce
              </button>
            )}
          </div>
          {d.overview && <p style={{ maxWidth: 720 }}>{d.overview}</p>}
          <div className="panel">
            <h2>{d.kind === "game" ? "Où l'acheter" : "Où regarder"}</h2>
            <WhereToWatch d={d} />
          </div>
          {d.externalLinks.length > 0 && (
            <div className="row">
              {d.externalLinks.map((l) => (
                <ExternalLink key={l.url} href={l.url} className="btn btn--ghost">
                  <Icon name="external" size={16} /> {l.label}
                </ExternalLink>
              ))}
            </div>
          )}
          {source === "tmdb" && (
            <p className="attribution">Données fournies par TMDB. Disponibilités : JustWatch.</p>
          )}
        </div>
      </div>
    </section>
  );
}
