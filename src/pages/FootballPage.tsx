import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSettings } from "../lib/settings";
import { COMPETITIONS, isFinished, listTeams, teamMatches, type Team } from "../football/footballData";
import { follow, listFollowed, unfollow } from "../football/repo";
import { MatchRow } from "../football/MatchList";
import { errorKind, type FetchErrorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { Icon } from "../components/Icon";

function TeamBlock({ team, apiKey, onRemove }: { team: Team; apiKey: string; onRemove: () => void }) {
  const { data = [], error, refetch, isLoading } = useQuery({
    queryKey: ["matches", team.id, apiKey],
    queryFn: () => teamMatches(team.id, apiKey),
  });
  const upcoming = data.filter((m) => !isFinished(m)).slice(0, 5);
  const results = data.filter(isFinished).reverse().slice(0, 5);
  return (
    <div className="panel section">
      <div className="section__head">
        <h2 className="row" style={{ gap: 10 }}>
          {team.crest && <img src={team.crest} alt="" width={28} height={28} />}
          {team.name}
        </h2>
        <button className="btn btn--ghost btn--danger" aria-label={`Ne plus suivre ${team.name}`} onClick={onRemove}>
          <Icon name="trash" size={18} />
        </button>
      </div>
      {error ? (
        errorKind(error) === "invalid-key" ? <KeyMissing source="football" invalid /> : <SourceError kind={errorKind(error) as FetchErrorKind} onRetry={() => refetch()} />
      ) : isLoading ? (
        <p className="muted">Chargement…</p>
      ) : (
        <>
          <h3 className="muted" style={{ fontSize: "0.85rem" }}>Prochains matchs</h3>
          {upcoming.length ? upcoming.map((m) => <MatchRow key={m.id} m={m} />) : <p className="muted">Aucun match dans les 30 prochains jours.</p>}
          <h3 className="muted" style={{ fontSize: "0.85rem", marginTop: 16 }}>Derniers résultats</h3>
          {results.length ? results.map((m) => <MatchRow key={m.id} m={m} />) : <p className="muted">Aucun résultat récent.</p>}
        </>
      )}
    </div>
  );
}

function TeamPicker({ apiKey, followed, onFollow }: { apiKey: string; followed: Set<number>; onFollow: (t: Team) => void }) {
  const [code, setCode] = useState("");
  const { data = [], error, isFetching } = useQuery({
    queryKey: ["teams", code, apiKey],
    enabled: !!code,
    queryFn: () => listTeams(code, apiKey),
    staleTime: 24 * 3600_000,
  });
  return (
    <div className="panel section stack">
      <h2>Suivre une équipe</h2>
      <select value={code} onChange={(e) => setCode(e.target.value)} aria-label="Compétition">
        <option value="">Choisir une compétition…</option>
        {COMPETITIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
      </select>
      {error && (errorKind(error) === "invalid-key" ? <KeyMissing source="football" invalid /> : <SourceError kind={errorKind(error) as FetchErrorKind} />)}
      {isFetching && <p className="muted">Chargement…</p>}
      <div className="team-grid">
        {data.filter((t) => !followed.has(t.id)).map((t) => (
          <button key={t.id} className="btn" style={{ justifyContent: "flex-start" }} onClick={() => onFollow(t)}>
            {t.crest && <img src={t.crest} alt="" width={20} height={20} />} {t.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FootballPage() {
  const { settings } = useSettings();
  const qc = useQueryClient();
  const { data: teams = [] } = useQuery({ queryKey: ["followed"], queryFn: listFollowed });
  const refresh = () => qc.invalidateQueries({ queryKey: ["followed"] });

  if (settings && !settings.footballKey) {
    return (
      <section className="page">
        <h1>Foot</h1>
        <KeyMissing source="football" />
      </section>
    );
  }
  const key = settings?.footballKey ?? "";
  return (
    <section className="page" style={{ maxWidth: 860 }}>
      <h1>Foot</h1>
      {teams.length === 0 && <p className="muted">Tu ne suis encore aucune équipe.</p>}
      {key && teams.map((t) => <TeamBlock key={t.id} team={t} apiKey={key} onRemove={async () => { await unfollow(t.id); await refresh(); }} />)}
      {key && <TeamPicker apiKey={key} followed={new Set(teams.map((t) => t.id))} onFollow={async (t) => { await follow(t); await refresh(); }} />}
      <p className="attribution">Données : football-data.org. Diffusion : consulte le diffuseur officiel.</p>
    </section>
  );
}
