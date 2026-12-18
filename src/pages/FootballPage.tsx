import { useMemo, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Segmented } from "antd";
import { useSettings } from "../lib/settings";
import {
  COMPETITIONS,
  DEFAULT_COMPETITIONS,
  competitionMatches,
  isFinished,
  isLive,
  standings,
  teamMatches,
  type Match,
  type Team,
} from "../football/footballData";
import { follow, listFollowed, unfollow } from "../football/repo";
import { errorKind, type FetchErrorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { Loader } from "../components/Loader";

/* ───── chosen competitions, kept between sessions ───── */

const COMP_KEY = "movyx-football-competitions";
const compListeners = new Set<() => void>();
let compCache: { raw: string | null; value: string[] } | null = null;

function readCompetitions(): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(COMP_KEY);
  } catch {
    /* storage unavailable: defaults */
  }
  if (compCache?.raw === raw) return compCache.value;
  let value = DEFAULT_COMPETITIONS;
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(parsed)) value = parsed.filter((c): c is string => COMPETITIONS.some((x) => x.code === c));
  } catch {
    /* unreadable: defaults */
  }
  compCache = { raw, value };
  return value;
}

function useCompetitions(): [string[], (code: string) => void] {
  const active = useSyncExternalStore(
    (l) => {
      compListeners.add(l);
      return () => compListeners.delete(l);
    },
    readCompetitions,
    () => DEFAULT_COMPETITIONS,
  );
  const toggle = (code: string) => {
    // Kept in the order of COMPETITIONS, whatever the order they were switched on.
    const next = active.includes(code)
      ? active.filter((c) => c !== code)
      : COMPETITIONS.map((c) => c.code).filter((c) => c === code || active.includes(c));
    try {
      localStorage.setItem(COMP_KEY, JSON.stringify(next));
    } catch {
      /* this session only */
    }
    compListeners.forEach((l) => l());
  };
  return [active, toggle];
}

/* ───── formatting ───── */

const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
/** Local calendar day, YYYY-MM-DD. */
const dayKey = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function dayLabel(key: string): string {
  const d = new Date(`${key}T12:00:00`);
  const today = new Date(`${dayKey(new Date().toISOString())}T12:00:00`);
  const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  if (diff === -1) return "Hier";
  const label = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function Crest({ team, size = 24 }: { team: Team; size?: number }) {
  return team.crest ? (
    <img className="fb-crest" src={team.crest} alt="" width={size} height={size} loading="lazy" />
  ) : (
    <span className="fb-crest fb-crest--none" style={{ width: size, height: size }} aria-hidden="true">
      {team.name.charAt(0)}
    </span>
  );
}

const OFF_LABEL: Record<string, string> = { POSTPONED: "Reporté", SUSPENDED: "Suspendu", CANCELLED: "Annulé" };

/** Score when played or live, kick-off time otherwise: the board's middle column. */
function Board({ m }: { m: Match }) {
  if (isLive(m) || isFinished(m))
    return (
      <span className={`fb-board ${isLive(m) ? "fb-board--live" : "fb-board--done"}`}>
        {m.score.home ?? (isLive(m) ? 0 : "-")}
        <span className="fb-board__sep">–</span>
        {m.score.away ?? (isLive(m) ? 0 : "-")}
      </span>
    );
  if (OFF_LABEL[m.status]) return <span className="fb-board fb-board--off">{OFF_LABEL[m.status]}</span>;
  return <span className="fb-board fb-board--time">{time(m.utcDate)}</span>;
}

function MatchLine({ m, followed }: { m: Match; followed: Set<number> }) {
  const outcome = isFinished(m) && m.score.home != null && m.score.away != null ? Math.sign(m.score.home - m.score.away) : null;
  const mine = followed.has(m.home.id) || followed.has(m.away.id);
  return (
    <li className={`fb-match${mine ? " fb-match--mine" : ""}`}>
      <span className={`fb-match__team fb-match__team--home${outcome === -1 ? " fb-match__team--lost" : ""}`}>
        <span className="fb-match__name">{m.home.name}</span>
        <Crest team={m.home} />
      </span>
      <Board m={m} />
      <span className={`fb-match__team${outcome === 1 ? " fb-match__team--lost" : ""}`}>
        <Crest team={m.away} />
        <span className="fb-match__name">{m.away.name}</span>
      </span>
      {isLive(m) && <span className="fb-live">En direct</span>}
    </li>
  );
}

function Problem({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return errorKind(error) === "invalid-key" ? (
    <KeyMissing source="football" invalid />
  ) : (
    <SourceError kind={errorKind(error) as FetchErrorKind} onRetry={onRetry} />
  );
}

/* ───── a competition: fixtures by day, or the table ───── */

function Standings({ code, apiKey, label, followed, onToggleFollow }: { code: string; apiKey: string; label: string; followed: Set<number>; onToggleFollow: (t: Team) => void }) {
  const table = useQuery({ queryKey: ["fb-standings", code, apiKey], queryFn: () => standings(code, apiKey), staleTime: 30 * 60_000 });
  if (table.isLoading) return <Loader compact label={`Chargement du classement de ${label}…`} />;
  if (table.error) return <Problem error={table.error} onRetry={() => table.refetch()} />;
  return (
    <>
      {(table.data ?? []).map((g) => (
        <div key={g.group ?? "all"} className="fb-table-wrap">
          {g.group && <h3 className="fb-day__label">{g.group}</h3>}
          <table className="fb-table">
            <thead>
              <tr>
                <th scope="col" className="fb-table__pos">
                  #
                </th>
                <th scope="col">Équipe</th>
                <th scope="col" className="fb-table__num">
                  <abbr title="Matchs joués">J</abbr>
                </th>
                <th scope="col" className="fb-table__num">
                  <abbr title="Différence de buts">Diff.</abbr>
                </th>
                <th scope="col" className="fb-table__num">
                  Pts
                </th>
                <th scope="col">
                  <span className="sr-only">Suivre</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r) => {
                const on = followed.has(r.team.id);
                return (
                  <tr key={r.team.id} className={on ? "fb-table__row--mine" : undefined}>
                    <td className="fb-table__pos">{r.position}</td>
                    <td>
                      <span className="fb-table__team">
                        <Crest team={r.team} size={20} /> {r.team.name}
                      </span>
                    </td>
                    <td className="fb-table__num">{r.played}</td>
                    <td className="fb-table__num">{r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}</td>
                    <td className="fb-table__num fb-table__pts">{r.points}</td>
                    <td className="fb-table__act">
                      <button
                        type="button"
                        className={`fb-star${on ? " fb-star--on" : ""}`}
                        aria-pressed={on}
                        aria-label={on ? `Ne plus suivre ${r.team.name}` : `Suivre ${r.team.name}`}
                        title={on ? "Ne plus suivre" : "Suivre cette équipe"}
                        onClick={() => onToggleFollow(r.team)}
                      >
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                          <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}

function Fixtures({ code, apiKey, label, followed }: { code: string; apiKey: string; label: string; followed: Set<number> }) {
  const [showAll, setShowAll] = useState(false);
  const matches = useQuery({ queryKey: ["fb-comp", code, apiKey], queryFn: () => competitionMatches(code, apiKey), staleTime: 5 * 60_000 });

  const days = useMemo(() => {
    const groups = new Map<string, Match[]>();
    for (const m of matches.data?.matches ?? []) groups.set(dayKey(m.utcDate), [...(groups.get(dayKey(m.utcDate)) ?? []), m]);
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [matches.data]);

  if (matches.isLoading) return <Loader compact label={`Chargement des matchs de ${label}…`} />;
  if (matches.error) return <Problem error={matches.error} onRetry={() => matches.refetch()} />;
  if (days.length === 0) return <p className="fb-empty">Aucun match dans les trois prochaines semaines : la compétition fait une pause.</p>;

  const today = dayKey(new Date().toISOString());
  const upcoming = days.findIndex(([k]) => k >= today);
  const first = upcoming === -1 ? days.length - 1 : upcoming;
  // Collapsed: the last day with results, then today or the next match days.
  const from = upcoming === -1 ? Math.max(0, days.length - 4) : Math.max(0, first - 1);
  const shown = showAll ? days : days.slice(from, from + 4);

  return (
    <>
      {shown.map(([k, ms]) => (
        <div key={k} className="fb-day">
          <h3 className={`fb-day__label${k === today ? " fb-day__label--today" : ""}`}>
            {dayLabel(k)}
            {ms[0].matchday ? <span className="fb-day__round">{ms[0].matchday}e journée</span> : null}
          </h3>
          <ul className="fb-day__list">
            {ms.map((m) => (
              <MatchLine key={m.id} m={m} followed={followed} />
            ))}
          </ul>
        </div>
      ))}
      {days.length > 4 && (
        <button type="button" className="fb-more" onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}>
          {showAll ? "Afficher moins" : `Voir les ${days.length} jours de match`}
        </button>
      )}
    </>
  );
}

function CompetitionBlock({ code, apiKey, followed, onToggleFollow }: { code: string; apiKey: string; followed: Set<number>; onToggleFollow: (t: Team) => void }) {
  const label = COMPETITIONS.find((c) => c.code === code)!.label;
  const [view, setView] = useState<"matches" | "table">("matches");
  // Shares the fixtures' cache entry: only read here for the emblem.
  const { data } = useQuery({ queryKey: ["fb-comp", code, apiKey], queryFn: () => competitionMatches(code, apiKey), staleTime: 5 * 60_000 });

  return (
    <section className="fb-comp" aria-labelledby={`fb-comp-${code}`}>
      <header className="fb-comp__head">
        {data?.emblem && <img className="fb-comp__emblem" src={data.emblem} alt="" width={32} height={32} />}
        <h2 id={`fb-comp-${code}`} className="fb-comp__title">
          {label}
        </h2>
        <Segmented
          aria-label={`Vue de ${label}`}
          value={view}
          onChange={(v) => setView(v as "matches" | "table")}
          options={[
            { value: "matches", label: "Matchs" },
            { value: "table", label: "Classement" },
          ]}
        />
      </header>
      {view === "matches" ? (
        <Fixtures code={code} apiKey={apiKey} label={label} followed={followed} />
      ) : (
        <Standings code={code} apiKey={apiKey} label={label} followed={followed} onToggleFollow={onToggleFollow} />
      )}
    </section>
  );
}

/* ───── followed teams: their next match and last result ───── */

function TeamCard({ team, apiKey, onUnfollow }: { team: Team; apiKey: string; onUnfollow: () => void }) {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["matches", team.id, apiKey],
    queryFn: () => teamMatches(team.id, apiKey),
    staleTime: 5 * 60_000,
  });
  const next = data.find((m) => !isFinished(m));
  const last = [...data].reverse().find(isFinished);
  const home = (m: Match) => m.home.id === team.id;
  const opponent = (m: Match) => (home(m) ? m.away : m.home);
  const at = (m: Match) => (home(m) ? "contre" : "chez");
  let outcome: "win" | "draw" | "loss" | null = null;
  if (last && last.score.home != null && last.score.away != null) {
    const diff = (last.score.home - last.score.away) * (home(last) ? 1 : -1);
    outcome = diff > 0 ? "win" : diff < 0 ? "loss" : "draw";
  }

  return (
    <li className="fb-team">
      <div className="fb-team__head">
        <Crest team={team} size={36} />
        <strong className="fb-team__name">{team.name}</strong>
        <button type="button" className="fb-team__remove" aria-label={`Ne plus suivre ${team.name}`} title="Ne plus suivre" onClick={onUnfollow}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      {isLoading ? (
        <span className="fb-team__line">Chargement…</span>
      ) : error ? (
        <span className="fb-team__line">Matchs indisponibles pour le moment.</span>
      ) : (
        <>
          <span className="fb-team__line">
            {next ? (
              <>
                {isLive(next) ? <span className="fb-live">En direct</span> : `${dayLabel(dayKey(next.utcDate))}, ${time(next.utcDate)}`}{" "}
                {at(next)} {opponent(next).name}
              </>
            ) : (
              "Aucun match prévu"
            )}
          </span>
          {last && outcome && (
            <span className="fb-team__line fb-team__line--last">
              <span className={`fb-result fb-result--${outcome}`} title={outcome === "win" ? "Victoire" : outcome === "loss" ? "Défaite" : "Nul"}>
                {outcome === "win" ? "V" : outcome === "loss" ? "D" : "N"}
              </span>
              {last.score.home}–{last.score.away} {at(last)} {opponent(last).name}
            </span>
          )}
        </>
      )}
    </li>
  );
}

export function FootballPage() {
  const { settings } = useSettings();
  const qc = useQueryClient();
  const [active, toggleCompetition] = useCompetitions();
  const { data: teams = [] } = useQuery({ queryKey: ["followed"], queryFn: listFollowed });
  const followed = useMemo(() => new Set(teams.map((t) => t.id)), [teams]);
  const toggleFollow = async (t: Team) => {
    if (followed.has(t.id)) await unfollow(t.id);
    else await follow(t);
    await qc.invalidateQueries({ queryKey: ["followed"] });
  };

  if (settings && !settings.footballKey) {
    return (
      <div className="page page--narrow">
        <h1>Foot</h1>
        <KeyMissing source="football" />
      </div>
    );
  }
  const key = settings?.footballKey ?? "";
  if (!key) return <Loader />;

  return (
    <div className="page fb">
      <header className="fb__head">
        <h1>Foot</h1>
        <div className="fb-chips" role="group" aria-label="Compétitions affichées">
          {COMPETITIONS.map((c) => {
            const on = active.includes(c.code);
            return (
              <button key={c.code} type="button" className={`fb-chip${on ? " fb-chip--on" : ""}`} aria-pressed={on} onClick={() => toggleCompetition(c.code)}>
                <span className="fb-chip__dot" aria-hidden="true" />
                {c.label}
              </button>
            );
          })}
        </div>
      </header>

      {teams.length > 0 ? (
        <section className="fb-teams" aria-labelledby="fb-teams-title">
          <h2 id="fb-teams-title" className="fb-section-title">
            Mes équipes
          </h2>
          <ul className="fb-teams__list">
            {teams.map((t) => (
              <TeamCard key={t.id} team={t} apiKey={key} onUnfollow={() => void toggleFollow(t)} />
            ))}
          </ul>
        </section>
      ) : (
        <p className="fb-hint">Pour suivre une équipe, ouvrez le classement d'une compétition et touchez l'étoile à côté de son nom.</p>
      )}

      {active.length === 0 ? (
        <p className="fb-empty">Activez une compétition ci-dessus pour voir ses matchs.</p>
      ) : (
        <div className="fb-comps">
          {active.map((code) => (
            <CompetitionBlock key={code} code={code} apiKey={key} followed={followed} onToggleFollow={(t) => void toggleFollow(t)} />
          ))}
        </div>
      )}

      <p className="fb-credit">Données : football-data.org. Pour regarder un match, passez par son diffuseur officiel.</p>
    </div>
  );
}
