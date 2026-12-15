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
  home: Team;
  away: Team;
  status: string;
  score: { home: number | null; away: number | null };
}

export const COMPETITIONS: { code: string; label: string }[] = [
  { code: "FL1", label: "Ligue 1" },
  { code: "PL", label: "Premier League" },
  { code: "PD", label: "Liga" },
  { code: "SA", label: "Serie A" },
  { code: "BL1", label: "Bundesliga" },
  { code: "CL", label: "Ligue des champions" },
];

interface FdTeam { id: number; name: string; shortName?: string | null; crest?: string | null }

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
  const data = await get<{
    matches: {
      id: number;
      utcDate: string;
      status: string;
      competition: { name: string };
      homeTeam: FdTeam;
      awayTeam: FdTeam;
      score: { fullTime: { home: number | null; away: number | null } };
    }[];
  }>(`/teams/${teamId}/matches?dateFrom=${day(shift(now, -14))}&dateTo=${day(shift(now, 30))}`, key, f);
  return data.matches.map((m) => ({
    id: m.id,
    utcDate: m.utcDate,
    status: m.status,
    competition: m.competition.name,
    home: toTeam(m.homeTeam),
    away: toTeam(m.awayTeam),
    score: { home: m.score.fullTime.home, away: m.score.fullTime.away },
  }));
}

export const isFinished = (m: Match) => m.status === "FINISHED" || m.status === "AWARDED";
