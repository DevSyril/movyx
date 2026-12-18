import { describe, expect, it } from "vitest";
import { competitionMatches, listTeams, standings, teamMatches } from "./footballData";
import { ApiError, type HttpFetch } from "../lib/http";

const matchesBody = {
  matches: [
    {
      id: 1, utcDate: "2026-12-10T20:00:00Z", status: "FINISHED", competition: { name: "Ligue 1" },
      homeTeam: { id: 524, name: "Paris Saint-Germain FC", shortName: "PSG", crest: "psg.png" },
      awayTeam: { id: 516, name: "Olympique de Marseille", shortName: "Marseille", crest: "om.png" },
      score: { fullTime: { home: 2, away: 1 } },
    },
    {
      id: 2, utcDate: "2026-12-21T20:00:00Z", status: "TIMED", competition: { name: "Ligue 1" },
      homeTeam: { id: 523, name: "Olympique Lyonnais", shortName: "Lyon", crest: null },
      awayTeam: { id: 524, name: "Paris Saint-Germain FC", shortName: "PSG", crest: "psg.png" },
      score: { fullTime: { home: null, away: null } },
    },
  ],
};

describe("football-data", () => {
  it("teamMatches maps scores and null for scheduled", async () => {
    const m = await teamMatches(524, "K", async () => new Response(JSON.stringify(matchesBody)), new Date("2026-12-15T12:00:00Z"));
    expect(m[0]).toEqual({
      id: 1, utcDate: "2026-12-10T20:00:00Z", status: "FINISHED", competition: "Ligue 1", matchday: null,
      home: { id: 524, name: "PSG", crest: "psg.png" }, away: { id: 516, name: "Marseille", crest: "om.png" },
      score: { home: 2, away: 1 },
    });
    expect(m[1].score).toEqual({ home: null, away: null });
    expect(m[1].home.crest).toBeUndefined();
  });

  it("sends X-Auth-Token header and date window", async () => {
    let url = "";
    let token: string | null = null;
    const f: HttpFetch = async (u, init) => {
      url = u;
      token = new Headers(init?.headers).get("X-Auth-Token");
      return new Response(JSON.stringify({ matches: [] }));
    };
    await teamMatches(524, "SECRET", f, new Date("2026-12-15T12:00:00Z"));
    expect(token).toBe("SECRET");
    const u = new URL(url);
    expect(u.pathname).toBe("/v4/teams/524/matches");
    expect(u.searchParams.get("dateFrom")).toBe("2026-12-01");
    expect(u.searchParams.get("dateTo")).toBe("2027-01-14");
  });

  it("429 becomes ApiError with status 429", async () => {
    const err = (await teamMatches(1, "K", async () => new Response("{}", { status: 429 })).catch((e: ApiError) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(429);
  });

  it("listTeams maps teams of a competition", async () => {
    const t = await listTeams("FL1", "K", async () => new Response(JSON.stringify({ teams: [{ id: 524, name: "Paris Saint-Germain FC", shortName: "PSG", crest: "c" }] })));
    expect(t).toEqual([{ id: 524, name: "PSG", crest: "c" }]);
  });

  it("competitionMatches reads a week back and three weeks ahead, with the emblem", async () => {
    let url = "";
    const f: HttpFetch = async (u) => {
      url = u;
      return new Response(JSON.stringify({ competition: { emblem: "pd.png" }, matches: [{ ...matchesBody.matches[0], matchday: 17 }] }));
    };
    const r = await competitionMatches("PD", "K", f, new Date("2026-12-15T12:00:00Z"));
    const u = new URL(url);
    expect(u.pathname).toBe("/v4/competitions/PD/matches");
    expect([u.searchParams.get("dateFrom"), u.searchParams.get("dateTo")]).toEqual(["2026-12-08", "2027-01-05"]);
    expect(r.emblem).toBe("pd.png");
    expect(r.matches[0]).toMatchObject({ id: 1, matchday: 17, score: { home: 2, away: 1 } });
  });

  it("standings keeps the overall tables and names groups", async () => {
    const row = { position: 1, team: { id: 86, name: "Real Madrid CF", shortName: "Real Madrid", crest: "rm.png" }, playedGames: 16, goalDifference: 20, points: 40 };
    const f: HttpFetch = async () =>
      new Response(
        JSON.stringify({
          standings: [
            { type: "TOTAL", group: "GROUP_A", table: [row] },
            { type: "HOME", group: "GROUP_A", table: [row] },
          ],
        }),
      );
    expect(await standings("CL", "K", f)).toEqual([
      { group: "Groupe A", rows: [{ position: 1, team: { id: 86, name: "Real Madrid", crest: "rm.png" }, played: 16, goalDifference: 20, points: 40 }] },
    ]);
  });
});
