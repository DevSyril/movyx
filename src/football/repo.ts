import { getDb } from "../lib/db";
import type { Team } from "./footballData";

export async function listFollowed(): Promise<Team[]> {
  const db = await getDb();
  const rows = await db.select<{ team_id: number; name: string; crest: string | null }[]>("SELECT * FROM followed_teams ORDER BY name");
  return rows.map((r) => ({ id: r.team_id, name: r.name, crest: r.crest ?? undefined }));
}

export async function follow(team: Team): Promise<void> {
  const db = await getDb();
  await db.execute("INSERT OR REPLACE INTO followed_teams (team_id, name, crest) VALUES ($1, $2, $3)", [team.id, team.name, team.crest ?? null]);
}

export async function unfollow(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM followed_teams WHERE team_id = $1", [id]);
}
