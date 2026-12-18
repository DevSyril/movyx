import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Select, Empty, Space, Typography, Button, Segmented } from "antd";
import type { MediaKind } from "../media/types";
import { discoverTmdb } from "../media/tmdb";
import { discoverAnilist, type AnilistDiscoverParams } from "../media/anilist";
import { useSettings } from "../lib/settings";
import { PosterGrid, PosterSkeleton } from "../components/Rail";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { errorKind } from "../lib/http";

const { Text } = Typography;

const KINDS: { value: MediaKind; label: string }[] = [
  { value: "movie", label: "Films" },
  { value: "tv", label: "Séries" },
  { value: "anime", label: "Animes" },
];

const SORT_OPTIONS = [
  { value: "popularity.desc", label: "Popularité" },
  { value: "release_date.desc", label: "Date de sortie" },
  { value: "vote_average.desc", label: "Note" },
  { value: "vote_count.desc", label: "Nombre de votes" },
];

const GENRES_MOVIE = [
  { id: 28, name: "Action" },
  { id: 12, name: "Aventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comédie" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentaire" },
  { id: 18, name: "Drame" },
  { id: 10751, name: "Familial" },
  { id: 14, name: "Fantastique" },
  { id: 36, name: "Histoire" },
  { id: 27, name: "Horreur" },
  { id: 10402, name: "Musique" },
  { id: 9648, name: "Mystère" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Science-Fiction" },
  { id: 10770, name: "Téléfilm" },
  { id: 53, name: "Thriller" },
  { id: 10752, name: "Guerre" },
  { id: 37, name: "Western" },
];

const GENRES_TV = [
  { id: 10759, name: "Action & Adventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comédie" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentaire" },
  { id: 18, name: "Drame" },
  { id: 10751, name: "Familial" },
  { id: 10762, name: "Kids" },
  { id: 9648, name: "Mystère" },
  { id: 10763, name: "News" },
  { id: 10764, name: "Reality" },
  { id: 10765, name: "Sci-Fi & Fantasy" },
  { id: 10766, name: "Soap" },
  { id: 10767, name: "Talk" },
  { id: 10768, name: "War & Politics" },
  { id: 37, name: "Western" },
];

const ANILIST_GENRES = [
  "Action", "Adventure", "Comedy", "Drama", "Ecchi", "Fantasy", "Horror",
  "Mahou Shoujo", "Mecha", "Music", "Mystery", "Psychological", "Romance",
  "Sci-Fi", "Slice of Life", "Sports", "Supernatural", "Thriller"
];

const COUNTRIES = [
  { code: "US", name: "États-Unis" },
  { code: "FR", name: "France" },
  { code: "JP", name: "Japon" },
  { code: "KR", name: "Corée du Sud" },
  { code: "GB", name: "Royaume-Uni" },
  { code: "DE", name: "Allemagne" },
  { code: "CA", name: "Canada" },
  { code: "IN", name: "Inde" },
  { code: "CN", name: "Chine" },
  { code: "ES", name: "Espagne" },
  { code: "IT", name: "Italie" },
  { code: "AU", name: "Australie" },
  { code: "BR", name: "Brésil" },
  { code: "MX", name: "Mexique" },
];

function getGenreOptions(kind: MediaKind) {
  if (kind === "movie") return GENRES_MOVIE;
  if (kind === "tv") return GENRES_TV;
  return ANILIST_GENRES.map((name, i) => ({ id: i + 1, name }));
}

export function BrowsePage() {
  const [params, setParams] = useSearchParams();
  const { settings } = useSettings();
  
  const kind = (params.get("kind") as MediaKind) || "movie";
  const genre = params.get("genre") || "";
  const year = params.get("year") || "";
  const country = params.get("country") || "";
  const sort = params.get("sort") || "popularity.desc";
  const minRating = Number(params.get("minRating") || 0);
  const page = Number(params.get("page") || 1);

  const tmdbKey = settings?.tmdbKey ?? "";
  const genreOptions = getGenreOptions(kind);
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 1900 }, (_, i) => String(currentYear - i));

  const updateParams = (newParams: Record<string, string | number | undefined>, resetPage = true) => {
    const next = new URLSearchParams(params);
    Object.entries(newParams).forEach(([k, v]) => {
      if (v !== undefined && v !== "") next.set(k, String(v));
      else next.delete(k);
    });
    if (resetPage) next.set("page", "1");
    setParams(next, { replace: true });
  };

  const setPage = (newPage: number) => {
    updateParams({ page: newPage }, false);
  };

  const handleKindChange = (value: MediaKind) => {
    updateParams({ kind: value, genre: "", year: "", country: "", page: 1 });
  };

  const enabled = kind !== "anime" ? !!tmdbKey : true;

  const { data: tmdbData, isLoading: tmdbLoading, error: tmdbError, refetch: tmdbRefetch } = useQuery({
    queryKey: ["discover", kind, genre, year, country, sort, minRating, page, tmdbKey],
    enabled: enabled && kind !== "anime",
    queryFn: () => discoverTmdb(kind as "movie" | "tv", tmdbKey, settings?.region || "FR", {
      with_genres: genre,
      year,
      with_origin_country: country,
      sort_by: sort,
      "vote_average.gte": minRating ? String(minRating) : undefined,
      page: String(page),
    }),
  });

  const anilistParams: AnilistDiscoverParams = useMemo(() => ({
    genre: genre || undefined,
    seasonYear: year ? Number(year) : undefined,
    sort,
    page,
    perPage: 20,
  }), [genre, year, sort, page]);

  const { data: anilistData, isLoading: anilistLoading } = useQuery({
    queryKey: ["anilist-discover", anilistParams],
    enabled: kind === "anime",
    queryFn: () => discoverAnilist(anilistParams),
  });

  const items = useMemo(() => {
    if (kind === "anime") return anilistData?.media ?? [];
    return tmdbData?.results ?? [];
  }, [kind, tmdbData, anilistData]);

  const totalPages = kind === "anime" ? (anilistData?.pageInfo.lastPage ?? 1) : (tmdbData?.total_pages ?? 1);
  const totalResults = kind === "anime" ? (anilistData?.pageInfo.total ?? 0) : (tmdbData?.total_results ?? 0);

  if (settings && !tmdbKey && kind !== "anime") {
    return <div className="page"><KeyMissing source="tmdb" /></div>;
  }

  if (tmdbError) {
    const k = errorKind(tmdbError);
    return (
      <div className="page">
        {k === "invalid-key" ? <KeyMissing source="tmdb" invalid /> : <SourceError kind={k} onRetry={() => tmdbRefetch()} />}
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page__head">
        <h1>Explorer</h1>
        <Segmented
          options={KINDS.map((k) => ({ label: k.label, value: k.value }))}
          value={kind}
          onChange={(v) => handleKindChange(v as MediaKind)}
          aria-label="Type de contenu"
        />
      </div>
      <div className="filters">
        <Select
          style={{ width: "100%" }}
          value={genre || undefined}
          onChange={(value) => updateParams({ genre: value || undefined })}
          options={genreOptions.map((g) => ({ label: g.name, value: String(g.id) }))}
          placeholder="Genre"
          allowClear
          aria-label="Genre"
        />
        <Select
          style={{ width: "100%" }}
          value={year || undefined}
          onChange={(value) => updateParams({ year: value || undefined })}
          options={years.map((y) => ({ label: y, value: y }))}
          placeholder="Année"
          allowClear
          aria-label="Année"
        />
        <Select
          style={{ width: "100%" }}
          value={country || undefined}
          onChange={(value) => updateParams({ country: value || undefined })}
          options={COUNTRIES.map((c) => ({ label: c.name, value: c.code }))}
          placeholder="Pays"
          allowClear
          aria-label="Pays d'origine"
        />
        <Select
          style={{ width: "100%" }}
          value={sort}
          onChange={(value) => updateParams({ sort: value })}
          options={SORT_OPTIONS.map((s) => ({ label: s.label, value: s.value }))}
          aria-label="Tri"
        />
        <Select
          style={{ width: "100%" }}
          value={minRating}
          onChange={(value) => updateParams({ minRating: value })}
          options={[
            { label: "Note min.", value: 0 },
            { label: "6+", value: 6 },
            { label: "7+", value: 7 },
            { label: "8+", value: 8 },
            { label: "9+", value: 9 },
          ].map((o) => ({ label: o.label, value: o.value }))}
          aria-label="Note minimale"
        />
      </div>

      {!(tmdbLoading || anilistLoading) && <Text type="secondary" style={{ marginBottom: 16, display: "block" }}>
        {totalResults.toLocaleString("fr-FR")} résultat{totalResults > 1 ? "s" : ""}, page {page} sur {totalPages.toLocaleString("fr-FR")}
      </Text>}

      {(tmdbLoading || anilistLoading) && <PosterSkeleton />}

      {!items.length && !tmdbLoading && !anilistLoading && (
        <Empty
          description="Aucun résultat pour ces filtres."
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      )}

      {items.length > 0 && (
        <PosterGrid items={items} />
      )}

      {totalPages > 1 && (
        <Space style={{ marginTop: 40, width: "100%", justifyContent: "center" }}>
          <Button
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Précédent
          </Button>
          <Button
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Suivant
          </Button>
        </Space>
      )}
    </div>
  );
}