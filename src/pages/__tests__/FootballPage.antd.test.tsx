import { beforeAll, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../../test/render";

// The page itself is covered in FootballPage.test.tsx; this file keeps the no-key case.

vi.mock("../../football/repo", () => ({
  listFollowed: async () => [
    { id: 1, name: "Paris Saint-Germain", crest: "https://example.com/psg.png" },
  ],
  follow: vi.fn(),
  unfollow: vi.fn(),
}));
vi.mock("../../football/footballData", () => ({
  COMPETITIONS: [{ code: "FL1", label: "Ligue 1" }],
  DEFAULT_COMPETITIONS: ["FL1"],
  competitionMatches: vi.fn(async () => ({ matches: [] })),
  standings: vi.fn(async () => []),
  isLive: () => false,
  listTeams: vi.fn(async () => [{ id: 2, name: "Olympique de Marseille", crest: "https://example.com/om.png" }]),
  teamMatches: vi.fn(async () => []),
  isFinished: (m: { score: { home: number | null; away: number | null } }) => m.score.home !== null,
}));
vi.mock("../../components/Icon", () => ({ Icon: () => <span data-testid="icon" /> }));

// Mock settings with key by default
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "test-key", region: "FR" }, save: vi.fn() }),
}));


describe("FootballPage (Ant Design) - without key", () => {
  beforeAll(() => {
    vi.resetModules();
    vi.doMock("../../lib/settings", () => ({
      useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" }, save: vi.fn() }),
    }));
  });

  it("shows key missing with Ant Design Alert/Result when no key", async function() {
    const { FootballPage: FootballPageNoKey } = await import("../FootballPage");
    renderAt(<FootballPageNoKey />);
    expect(await screen.findByText(/ajoute ta clé football-data.org/i)).toBeInTheDocument();
  });
});
