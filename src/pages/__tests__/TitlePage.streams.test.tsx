import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
vi.mock("../../components/VideoPlayer", () => ({
  VideoPlayer: ({ source }: { source: { url: string } }) => <video data-testid="video" src={source.url} />,
}));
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


const tmdbDune = () => ({
  detailsTmdb: async () => ({
    source: "tmdb", kind: "movie", id: "1", title: "Dune", year: 2021, poster: "https://example.com/poster.jpg",
    genres: ["Science-Fiction"], overview: "A mythic journey.", providers: [], externalLinks: [], totalUnits: null, ongoing: false,
  }),
});
const keyedSettings = () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
});

describe("TitlePage - stage and sources", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("has no 'Où regarder' / 'Sources' tabs", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("lists every plugin's streams in the panel's source select and plays the chosen one", async function() {
    const user = userEvent.setup();
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });

    await user.click(await screen.findByRole("button", { name: /regarder/i }));
    // no iframe stream: the first stream plays as direct video
    await waitFor(() => expect(screen.getByTestId("video")).toHaveAttribute("src", "https://movy.sx/video.m3u8"));

    await user.click(screen.getByRole("combobox", { name: /lecteur/i }));
    expect(await screen.findByTitle(/· 720p \(MP4\)/)).toBeInTheDocument();
    expect(screen.getByTitle(/· 720p \(HLS\)/)).toBeInTheDocument();
    await user.click(screen.getByTitle(/· 480p \(MP4\)/));
    await waitFor(() => expect(screen.getByTestId("video")).toHaveAttribute("src", "https://french-stream.net/video.mp4"));
  });

  it("shows a searching state in the player until streams arrive", async function() {
    let resolveStreams: (value: StreamSource[]) => void;
    const streamsPromise = new Promise<StreamSource[]>((resolve) => {
      resolveStreams = resolve;
    });
    vi.resetModules();
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [
        { id: "movySx", name: "movy.sx", baseUrl: "https://movy.sx", supports: ["movie"], search: vi.fn(), details: vi.fn(), streams: async () => streamsPromise },
      ],
    }));
    vi.doMock("../../media/tmdb", tmdbDune);
    vi.doMock("../../lib/settings", keyedSettings);

    const { TitlePage: TitlePageSlow } = await import("../TitlePage");
    renderAt(<TitlePageSlow />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await screen.findByRole("heading", { name: /dune/i });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /regarder/i }));
    expect((await screen.findAllByText(/recherche des lecteurs/i)).length).toBeGreaterThan(0);

    resolveStreams!([{ url: "https://movy.sx/video.mp4", quality: "1080p", type: "mp4" }]);
    await waitFor(() => expect(screen.getByTestId("video")).toHaveAttribute("src", "https://movy.sx/video.mp4"));
  });

  it("disables Play when no plugin returns a stream", async function() {
    vi.resetModules();
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [
        {
          id: "movySx", name: "movy.sx", baseUrl: "https://movy.sx", supports: ["movie"], search: vi.fn(), details: vi.fn(),
          streams: async () => {
            throw new Error("Network error");
          },
        },
      ],
    }));
    vi.doMock("../../media/tmdb", tmdbDune);
    vi.doMock("../../lib/settings", keyedSettings);

    const { TitlePage: TitlePageError } = await import("../TitlePage");
    renderAt(<TitlePageError />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("button", { name: /aucun lecteur/i })).toBeDisabled();
  });

  it("shows the cover first, then the embedded player once Play is clicked", async function() {
    vi.resetModules();
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [
        {
          id: "vidy",
          name: "vidy.st",
          baseUrl: "https://vidy.st",
          supports: ["movie", "tv"],
          search: vi.fn(),
          details: vi.fn(),
          streams: async () => [
            { url: "https://vidy.st/movie/1", quality: "auto", type: "iframe" as const },
            { url: "https://vidy.st/movie/1?alt", quality: "alt", type: "iframe" as const },
          ],
        },
      ],
    }));
    vi.doMock("../../lib/settings", () => ({
      useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
    }));

    const { TitlePage: TitlePageEmbed } = await import("../TitlePage");
    renderAt(<TitlePageEmbed />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });

    await screen.findByRole("heading", { name: /dune/i });
    expect(screen.queryByTitle(/dune — vidy\.st/i)).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /regarder/i }));
    const frame = await screen.findByTitle(/dune — vidy\.st/i);
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("src", "https://vidy.st/movie/1");
    // the cover info is gone while playing
    expect(screen.queryByRole("heading", { name: /dune/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /rabattre le panneau/i }));
    expect(screen.getByRole("button", { name: /ouvrir le panneau/i })).toHaveAttribute("aria-expanded", "false");
    await user.click(screen.getByRole("button", { name: /ouvrir le panneau/i }));

    await user.click(screen.getByRole("combobox", { name: /lecteur/i }));
    await user.click(await screen.findByTitle(/· alt/));
    expect(await screen.findByTitle(/dune — vidy\.st/i)).toHaveAttribute("src", "https://vidy.st/movie/1?alt");
  });

  it("keeps vidy as the default player when another embedded source arrives first in the list", async function() {
    vi.resetModules();
    const plugin = (id: string, url: string) => ({
      id, name: id, baseUrl: url, supports: ["movie"], search: vi.fn(), details: vi.fn(),
      streams: async () => [{ url, quality: "Auto", type: "iframe" as const }],
    });
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [plugin("frenchStream", "https://vidzy.org/embed-v.html"), plugin("vidy", "https://www.vidy.st/movie/1")],
    }));
    vi.doMock("../../media/tmdb", tmdbDune);
    vi.doMock("../../lib/settings", keyedSettings);

    const { TitlePage: TitlePageBoth } = await import("../TitlePage");
    renderAt(<TitlePageBoth />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    await userEvent.setup().click(await screen.findByRole("button", { name: /regarder/i }));
    expect(await screen.findByTitle(/dune — vidy/i)).toHaveAttribute("src", "https://www.vidy.st/movie/1");
  });

  describe("anime: Uqload by default", () => {
    const renderAnime = async (animeSama: () => Promise<StreamSource[]>) => {
      vi.resetModules();
      const plugin = (id: string, streams: () => Promise<StreamSource[]>) => ({
        id, name: id, baseUrl: "", supports: ["anime"], search: vi.fn(), details: vi.fn(), streams,
      });
      vi.doMock("../../plugins/registry", () => ({
        getPluginsForKind: () => [
          plugin("vidy", async () => [{ url: "https://www.vidy.st/anime/5/1", quality: "Auto", type: "iframe", label: "vidy" }]),
          plugin("animeSama", animeSama),
        ],
      }));
      vi.doMock("../../media/anilist", () => ({
        detailsAnilist: async () => ({
          source: "anilist", kind: "anime", id: "5", title: "Frieren", genres: [], providers: [], externalLinks: [], totalUnits: 12, ongoing: false,
        }),
      }));
      vi.doMock("../../lib/settings", keyedSettings);
      const { TitlePage: TitlePageAnime } = await import("../TitlePage");
      renderAt(<TitlePageAnime />, { path: "/title/:source/:kind/:id", route: "/title/anilist/anime/5" });
      await userEvent.setup().click(await screen.findByRole("button", { name: /lire s1 é1/i }));
    };

    it("waits for it rather than starting vidy", async () => {
      let found: (s: StreamSource[]) => void = () => {};
      await renderAnime(() => new Promise((resolve) => { found = resolve; }));
      expect((await screen.findAllByText(/recherche des lecteurs/i)).length).toBeGreaterThan(0);
      expect(screen.queryByTitle(/frieren — /i)).not.toBeInTheDocument();

      found([
        { url: "https://uqload.vc/embed-a.html", quality: "Auto", type: "iframe", label: "Uqload" },
        { url: "https://cdn.example/a.m3u8", quality: "1080p", type: "hls", label: "Vidmoly" },
      ]);
      expect(await screen.findByTitle(/frieren — animeSama/i)).toHaveAttribute("src", "https://uqload.vc/embed-a.html");
    });

    it("falls back to vidy when anime-sama has nothing", async () => {
      await renderAnime(async () => []);
      expect(await screen.findByTitle(/frieren — vidy/i)).toHaveAttribute("src", "https://www.vidy.st/anime/5/1");
    });
  });

  it("series: the episode picker drives the embedded player", async function() {
    vi.resetModules();
    const streams = vi.fn(async (pid: string) => [{ url: `https://vidy.st/${pid}`, quality: "auto", type: "iframe" as const }]);
    vi.doMock("../../plugins/registry", () => ({
      getPluginsForKind: () => [
        { id: "vidy", name: "vidy.st", baseUrl: "https://vidy.st", supports: ["tv"], search: vi.fn(), details: vi.fn(), streams },
      ],
    }));
    vi.doMock("../../media/tmdb", () => ({
      detailsTmdb: async () => ({
        source: "tmdb", kind: "tv", id: "9", title: "Severance", genres: [], providers: [], externalLinks: [],
        totalUnits: 19, ongoing: true,
        seasons: [{ number: 1, name: "Saison 1", episodes: 1 }, { number: 2, name: "Saison 2", episodes: 10 }],
      }),
    }));
    vi.doMock("../../lib/settings", () => ({
      useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
    }));

    const { TitlePage: TitlePageTv } = await import("../TitlePage");
    renderAt(<TitlePageTv />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/tv/9" });

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /lire s1 é1/i }));
    expect(await screen.findByTitle(/severance/i)).toHaveAttribute("src", "https://vidy.st/tv:9:1:1");

    await user.click(screen.getByRole("button", { name: /épisode suivant/i }));
    await waitFor(() => expect(screen.getByTitle(/severance/i)).toHaveAttribute("src", "https://vidy.st/tv:9:2:1"));

    await user.click(screen.getByRole("button", { name: /^épisode 7$/i }));
    await waitFor(() => expect(screen.getByTitle(/severance/i)).toHaveAttribute("src", "https://vidy.st/tv:9:2:7"));

    // back to the info cover
    await user.click(screen.getByRole("button", { name: /infos/i }));
    expect(await screen.findByRole("heading", { name: /severance/i })).toBeInTheDocument();
  });
});
