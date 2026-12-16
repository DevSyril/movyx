import { beforeAll, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";

vi.mock("../../football/repo", () => ({
  listFollowed: async () => [
    { id: 1, name: "Paris Saint-Germain", crest: "https://example.com/psg.png" },
  ],
  follow: vi.fn(),
  unfollow: vi.fn(),
}));
vi.mock("../../football/footballData", () => ({
  COMPETITIONS: [{ code: "FL1", label: "Ligue 1" }],
  listTeams: vi.fn(async () => [{ id: 2, name: "Olympique de Marseille", crest: "https://example.com/om.png" }]),
  teamMatches: vi.fn(async () => []),
  isFinished: (m: { score: { home: number | null; away: number | null } }) => m.score.home !== null,
}));
vi.mock("../../components/Icon", () => ({ Icon: () => <span data-testid="icon" /> }));

// Mock settings with key by default
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "test-key", region: "FR" }, save: vi.fn() }),
}));

import { FootballPage } from "../FootballPage";

describe("FootballPage (Ant Design) - with key", () => {
  it("renders followed teams with Ant Design Card", async function() {
    renderAt(<FootballPage />);
    expect(await screen.findByRole("heading", { name: /foot/i })).toBeInTheDocument();
    expect(await screen.findByText(/paris saint-germain/i)).toBeInTheDocument();
    const card = (await screen.findByText(/paris saint-germain/i)).closest(".ant-card");
    expect(card).toBeInTheDocument();
  });

  it("renders team picker with Ant Design Select and Card", async function() {
    renderAt(<FootballPage />);
    expect(await screen.findByText(/suivre une équipe/i)).toBeInTheDocument();
    const competitionSelect = screen.getByRole("combobox", { name: /compétition/i });
    expect(competitionSelect).toBeInTheDocument();
    expect(competitionSelect.closest(".ant-select")).toBeInTheDocument();
  });

  it("renders match rows with Ant Design List", async function() {
    renderAt(<FootballPage />);
    expect(await screen.findByText(/prochains matchs/i)).toBeInTheDocument();
    expect(await screen.findByText(/aucun match dans les 30 prochains jours/i)).toBeInTheDocument();
    expect(await screen.findByText(/derniers résultats/i)).toBeInTheDocument();
  });

  it("renders remove team button with Ant Design Button danger", async function() {
    renderAt(<FootballPage />);
    await screen.findByText(/paris saint-germain/i);
    const removeBtn = screen.getByRole("button", { name: /ne plus suivre paris saint-germain/i });
    expect(removeBtn).toBeInTheDocument();
    expect(removeBtn).toHaveClass("ant-btn-dangerous");
  });
});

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
