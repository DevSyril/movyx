import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";
import type { Match, Team } from "../../football/footballData";

const PSG: Team = { id: 1, name: "PSG" };
const OM: Team = { id: 2, name: "Marseille" };
const RMA: Team = { id: 3, name: "Real Madrid" };
const BAR: Team = { id: 4, name: "Barça" };

let followed: Team[] = [];
const follow = vi.fn(async (t: Team) => void followed.push(t));
const unfollow = vi.fn(async (id: number) => void (followed = followed.filter((t) => t.id !== id)));
vi.mock("../../football/repo", () => ({
  listFollowed: async () => [...followed],
  follow: (t: Team) => follow(t),
  unfollow: (id: number) => unfollow(id),
}));

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const match = (p: Partial<Match> & Pick<Match, "id" | "home" | "away">): Match => ({
  utcDate: hoursFromNow(30), competition: "Liga", status: "TIMED", matchday: 17, score: { home: null, away: null }, ...p,
});
const competitionMatches = vi.fn(async (code: string) => ({
  emblem: undefined,
  matches:
    code === "PD"
      ? [
          match({ id: 10, home: RMA, away: BAR, utcDate: hoursFromNow(-50), status: "FINISHED", score: { home: 3, away: 1 } }),
          match({ id: 11, home: BAR, away: RMA, status: "IN_PLAY", utcDate: hoursFromNow(-1), score: { home: 1, away: 0 } }),
        ]
      : [],
}));
const standings = vi.fn(async () => [
  { group: null, rows: [{ position: 1, team: RMA, played: 16, goalDifference: 20, points: 40 }, { position: 2, team: BAR, played: 16, goalDifference: -2, points: 30 }] },
]);
const teamMatches = vi.fn(async () => [
  match({ id: 20, home: PSG, away: OM, utcDate: hoursFromNow(-72), status: "FINISHED", score: { home: 0, away: 2 }, competition: "Ligue 1" }),
  match({ id: 21, home: OM, away: PSG, competition: "Ligue 1" }),
]);
vi.mock("../../football/footballData", async (orig) => ({
  ...(await orig<typeof import("../../football/footballData")>()),
  competitionMatches: (code: string) => competitionMatches(code),
  standings: () => standings(),
  teamMatches: () => teamMatches(),
}));
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "k", region: "FR" } }),
}));

import { FootballPage } from "../FootballPage";

describe("FootballPage", () => {
  beforeEach(() => {
    localStorage.clear();
    followed = [];
    vi.clearAllMocks();
  });

  it("shows the Champions League, Liga and Premier League by default", async () => {
    renderAt(<FootballPage />);
    const chips = await screen.findByRole("group", { name: /compétitions affichées/i });
    const on = within(chips).getAllByRole("button", { pressed: true }).map((b) => b.textContent);
    expect(on).toEqual(["Ligue des champions", "Liga", "Premier League"]);
    expect(await screen.findByRole("heading", { name: "Liga" })).toBeInTheDocument();
    expect(competitionMatches.mock.calls.map((c) => c[0]).sort()).toEqual(["CL", "PD", "PL"]);
  });

  it("switches a competition on or off, and remembers it", async () => {
    renderAt(<FootballPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Premier League" }));
    await userEvent.click(screen.getByRole("button", { name: "Ligue 1" }));
    expect(screen.queryByRole("heading", { name: "Premier League" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Ligue 1" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("movyx-football-competitions")!)).toEqual(["CL", "PD", "FL1"]);
  });

  it("lists matches by day: final score, live score, and a message for a quiet competition", async () => {
    renderAt(<FootballPage />);
    const liga = (await screen.findByRole("heading", { name: "Liga" })).closest("section")!;
    await within(liga).findByText("Barça", { selector: ".fb-match__team--lost .fb-match__name" });
    expect(liga.querySelector(".fb-board--done")).toHaveTextContent("3–1");
    expect(liga.querySelector(".fb-board--live")).toHaveTextContent("1–0");
    expect(within(liga).getByText("En direct")).toBeInTheDocument();
    const cl = screen.getByRole("heading", { name: "Ligue des champions" }).closest("section")!;
    expect(await within(cl).findByText(/la compétition fait une pause/i)).toBeInTheDocument();
  });

  it("follows a team from the standings, then shows its next match and last result", async () => {
    renderAt(<FootballPage />);
    const liga = (await screen.findByRole("heading", { name: "Liga" })).closest("section")!;
    await userEvent.click(within(liga).getByText("Classement"));
    await userEvent.click(await within(liga).findByRole("button", { name: "Suivre Real Madrid" }));
    expect(follow).toHaveBeenCalledWith(RMA);
    expect(await within(liga).findByRole("button", { name: "Ne plus suivre Real Madrid" })).toHaveAttribute("aria-pressed", "true");
  });

  it("summarises followed teams", async () => {
    followed = [PSG];
    renderAt(<FootballPage />);
    const mine = await screen.findByRole("region", { name: /mes équipes/i });
    expect(await within(mine).findByText(/chez Marseille/)).toBeInTheDocument(); // next match, away
    expect(within(mine).getByTitle("Défaite")).toHaveTextContent("D"); // lost 0–2 at home
    await userEvent.click(within(mine).getByRole("button", { name: "Ne plus suivre PSG" }));
    await waitFor(() => expect(unfollow).toHaveBeenCalledWith(1));
  });
});
