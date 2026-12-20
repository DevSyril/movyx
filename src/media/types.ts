export type Source =
  | "tmdb"
  | "anilist"
  | "football"
  | "movySx"
  | "animeSama"
  | "frenchStream"
  | "vidy";
export type MediaKind = "movie" | "tv" | "anime";

export interface MediaItem {
  source: Source;
  kind: MediaKind;
  id: string;
  title: string;
  year?: number;
  poster?: string;
  /** Wide landscape image used for hero banners. */
  backdrop?: string;
  overview?: string;
}

export type ProviderType = "flatrate" | "free" | "ads" | "rent" | "buy";

export interface Provider {
  name: string;
  logo?: string;
  type: ProviderType;
  url?: string;
}

/** An actor and their part, or a character and who voices them. */
export interface Person {
  name: string;
  role?: string;
  photo?: string;
}

/** A line of the technical sheet, ready to show. */
export interface Fact {
  label: string;
  value: string;
}

export interface MediaDetails extends MediaItem {
  genres: string[];
  trailerUrl?: string;
  providers: Provider[];
  providersLink?: string;
  externalLinks: { label: string; url: string }[];
  /** Episodes (séries/animes); null = unknown/ongoing. */
  totalUnits?: number | null;
  /** Still airing / publishing: the total may grow. */
  ongoing?: boolean;
  /** Séries: seasons with their episode count (specials excluded when regular seasons exist). */
  seasons?: Season[];
  cast?: Person[];
  facts?: Fact[];
  /** Served from the copy kept for downloaded media: the network was unreachable. */
  offline?: boolean;
}

export interface Season {
  number: number;
  name: string;
  episodes: number;
}

export const KIND_LABEL: Record<MediaKind, string> = {
  movie: "Film",
  tv: "Série / émission",
  anime: "Anime",
};
