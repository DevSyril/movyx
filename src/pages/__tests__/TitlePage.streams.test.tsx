import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";
import type { StreamSource } from "../../plugins/types";

vi.mock("../../media/tmdb", () => ({
  detailsTmdb: async () => ({
    source: "tmdb",
    kind: "movie",
    id: "1",
    title: "Dune",
    year: 2021,
    poster: "https://example.com/poster.jpg",
    genres: ["Science-Fiction", "Adventure"],
    overview: "A mythic journey.",
    providers: [],
    providersLink: undefined,
    externalLinks: [],
    trailerUrl: undefined,
    totalUnits: null,
    ongoing: false,
  }),
}));
vi.mock("../../media/anilist", () => ({ detailsAnilist: vi.fn() }));
vi.mock("../../media/rawg", () => ({ detailsRawg: vi.fn() }));
vi.mock("../../components/WatchlistButton", () => ({ WatchlistButton: () => <button data-testid="watchlist-btn">Ajouter</button> }));
vi.mock("../../components/Icon", () => ({ Icon: () => <span data-testid="icon" /> }));
vi.mock("../../components/ExternalLink", () => ({ ExternalLink: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>, openExternal: vi.fn() }));

vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
}));

vi.mock("../../plugins/registry", () => ({
  getPluginsForKind: () => [
    {
      id: "movySx",
      name: "movy.sx",
      baseUrl: "https://movy.sx",
      supports: ["movie", "tv"],
      search: vi.fn(),
      details: vi.fn(),
      streams: async () => [
        { url: "https://movy.sx/video.m3u8", quality: "1080p", type: "hls" as const },
        { url: "https://movy.sx/video.mp4", quality: "720p", type: "mp4" as const },
      ],
    },
    {
      id: "animeSama",
      name: "anime-sama.tv",
      baseUrl: "https://anime-sama.tv",
      supports: ["anime"],
      search: vi.fn(),
      details: vi.fn(),
      streams: async () => [
        { url: "https://anime-sama.tv/video.m3u8", quality: "720p", type: "hls" as const },
      ],
    },
    {
      id: "frenchStream",
      name: "french-stream.net",
      baseUrl: "https://french-stream.net",
      supports: ["movie", "tv"],
      search: vi.fn(),
      details: vi.fn(),
      streams: async () => [
        { url: "https://french-stream.net/video.mp4", quality: "480p", type: "mp4" as const },
      ],
    },
  ],
}));

describe("TitlePage - Streams tab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows Sources tab", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });
    expect(screen.getByRole("tab", { name: /sources/i })).toBeInTheDocument();
  });

  it("loads and displays streams from plugins", async function() {
    const user = userEvent.setup();
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });

    // Click on Sources tab
    const sourcesTab = screen.getByRole("tab", { name: /sources/i });
    await user.click(sourcesTab);

    // Should show tabs for each source
    expect(await screen.findByRole("tab", { name: /movy\.sx/i })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: /anime-sama/i })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: /french-stream/i })).toBeInTheDocument();

    // Should show play/download buttons for movySx streams
    expect(await screen.findByRole("button", { name: /lire 1080p/i })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /télécharger 720p/i })).toBeInTheDocument();
  });

  it("shows loading state while fetching streams", async function() {
    let resolveStreams: (value: StreamSource[]) => void;
    const streamsPromise = new Promise<StreamSource[]>((resolve) => {
      resolveStreams = resolve;
    });

    vi.resetModules();
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [
        {
          id: "movySx",
          name: "movy.sx",
          baseUrl: "https://movy.sx",
          supports: ["movie", "tv"],
          search: vi.fn(),
          details: vi.fn(),
          streams: async () => streamsPromise,
        },
      ],
    }));
    vi.doMock("../../media/tmdb", () => ({
      detailsTmdb: async () => ({
        source: "tmdb",
        kind: "movie",
        id: "1",
        title: "Dune",
        year: 2021,
        poster: "https://example.com/poster.jpg",
        genres: ["Science-Fiction"],
        overview: "A mythic journey.",
        providers: [],
        providersLink: undefined,
        externalLinks: [],
        trailerUrl: undefined,
        totalUnits: null,
        ongoing: false,
      }),
    }));
    vi.doMock("../../lib/settings", () => ({
      useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
    }));

    const { TitlePage: TitlePageSlow } = await import("../TitlePage");
    renderAt(<TitlePageSlow />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });

    const user = userEvent.setup();
    const sourcesTab = screen.getByRole("tab", { name: /sources/i });
    await user.click(sourcesTab);

    // Should show loading indicator before streams resolve
    expect(await screen.findByText(/chargement des sources/i)).toBeInTheDocument();

    // Resolve streams
    resolveStreams!([{ url: "https://movy.sx/video.m3u8", quality: "1080p", type: "hls" }]);
    await screen.findByRole("button", { name: /lire 1080p/i });
  });

  it("shows 'no streams found' when all plugins return empty", async function() {
    vi.resetModules();
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [
        {
          id: "movySx",
          name: "movy.sx",
          baseUrl: "https://movy.sx",
          supports: ["movie", "tv"],
          search: vi.fn(),
          details: vi.fn(),
          streams: async () => {
            throw new Error("Network error");
          },
        },
      ],
    }));
    vi.doMock("../../media/tmdb", () => ({
      detailsTmdb: async () => ({
        source: "tmdb",
        kind: "movie",
        id: "1",
        title: "Dune",
        year: 2021,
        poster: "https://example.com/poster.jpg",
        genres: ["Science-Fiction"],
        overview: "A mythic journey.",
        providers: [],
        providersLink: undefined,
        externalLinks: [],
        trailerUrl: undefined,
        totalUnits: null,
        ongoing: false,
      }),
    }));
    vi.doMock("../../lib/settings", () => ({
      useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
    }));

    const { TitlePage: TitlePageError } = await import("../TitlePage");
    renderAt(<TitlePageError />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });

    const user = userEvent.setup();
    const sourcesTab = screen.getByRole("tab", { name: /sources/i });
    await user.click(sourcesTab);

    // Should show "no streams found" message
    expect(await screen.findByText(/aucun flux trouvé/i)).toBeInTheDocument();
  });
});