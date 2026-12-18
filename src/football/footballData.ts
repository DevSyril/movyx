import { getJson, type HttpFetch } from "../lib/http";

const API = "https://api.football-data.org/v4";

export interface Team {
  id: number;
  name: string;
  crest?: string;
}

export interface Match {
  id: number;
  utcDate: string;
  competition: string;
  /** League round, when the competition has rounds. */
  matchday?: number | null;
  home: Team;
  away: Team;
  status: string;
  score: { home: number | null; away: number | null };
}

export const COMPETITIONS: { code: string; label: string }[] = [
  { code: "CL", label: "Ligue des champions" },
  { code: "PD", label: "Liga" },
  { code: "PL", label: "Premier League" },
  { code: "FL1", label: "Ligue 1" },
  { code: "SA", label: "Serie A" },
  { code: "BL1", label: "Bundesliga" },
];

/** Shown until the user picks their own. */
export const DEFAULT_COMPETITIONS = ["CL", "PD", "PL"];

interface FdTeam { id: number; name: string; shortName?: string | null; crest?: string | null }

interface FdMatch {
  id: number;
  utcDate: string;
  status: string;
  matchday?: number | null;
  competition: { name: string; emblem?: string | null };
  homeTeam: FdTeam;
  awayTeam: FdTeam;
  score: { fullTime: { home: number | null; away: number | null } };
}

const toMatch = (m: FdMatch): Match => ({
  id: m.id,
  utcDate: m.utcDate,
  status: m.status,
  matchday: m.matchday ?? null,
  competition: m.competition.name,
  home: toTeam(m.homeTeam),
  away: toTeam(m.awayTeam),
  score: { home: m.score.fullTime.home, away: m.score.fullTime.away },
});

const toTeam = (t: FdTeam): Team => ({ id: t.id, name: t.shortName || t.name, crest: t.crest || undefined });

const day = (d: Date) => d.toISOString().slice(0, 10);
const shift = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

function get<T>(path: string, key: string, f?: HttpFetch) {
  return getJson<T>(API + path, { source: "football", fetch: f, init: { headers: { "X-Auth-Token": key } } });
}

export async function listTeams(code: string, key: string, f?: HttpFetch): Promise<Team[]> {
  const data = await get<{ teams: FdTeam[] }>(`/competitions/${code}/teams`, key, f);
  return data.teams.map(toTeam);
}

export async function teamMatches(teamId: number, key: string, f?: HttpFetch, now = new Date()): Promise<Match[]> {
  const data = await get<{ matches: FdMatch[] }>(
    `/teams/${teamId}/matches?dateFrom=${day(shift(now, -14))}&dateTo=${day(shift(now, 30))}`,
    key,
    f,
  );
  return data.matches.map(toMatch);
}

export interface CompetitionMatches {
  emblem?: string;
  matches: Match[];
}

/** A competition's recent results and coming fixtures (a week back, three ahead: enough to span a break). */
export async function competitionMatches(code: string, key: string, f?: HttpFetch, now = new Date()): Promise<CompetitionMatches> {
  const data = await get<{ competition?: { emblem?: string | null }; matches: FdMatch[] }>(
    `/competitions/${code}/matches?dateFrom=${day(shift(now, -7))}&dateTo=${day(shift(now, 21))}`,
    key,
    f,
  );
  return { emblem: data.competition?.emblem || undefined, matches: data.matches.map(toMatch) };
}

export interface StandingRow {
  position: number;
  team: Team;
  played: number;
  goalDifference: number;
  points: number;
}

export interface StandingGroup {
  /** Set for competitions played in groups. */
  group: string | null;
  rows: StandingRow[];
}

export async function standings(code: string, key: string, f?: HttpFetch): Promise<StandingGroup[]> {
  const data = await get<{
    standings: {
      type: string;
      group?: string | null;
      table: { position: number; team: FdTeam; playedGames: number; goalDifference: number; points: number }[];
    }[];
  }>(`/competitions/${code}/standings`, key, f);
  return data.standings
    .filter((s) => s.type === "TOTAL")
    .map((s) => ({
      group: s.group ? s.group.replace(/^GROUP_/, "Groupe ") : null,
      rows: s.table.map((r) => ({
        position: r.position,
        team: toTeam(r.team),
        played: r.playedGames,
        goalDifference: r.goalDifference,
        points: r.points,
      })),
    }));
}

export const isLive = (m: Match) => m.status === "IN_PLAY" || m.status === "PAUSED" || m.status === "LIVE";

export const isFinished = (m: Match) => m.status === "FINISHED" || m.status === "AWARDED";
