import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { confirm, save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import * as repo from "../nights/repo";
import { tally } from "../nights/vote";
import { toIcs } from "../nights/ics";
import { formatNightDate, toLocalInput } from "../nights/format";
import { listWatchlist } from "../watchlist/repo";
import { searchAll } from "../media/search";
import { useSettings } from "../lib/settings";
import type { MediaItem } from "../media/types";
import { Icon } from "../components/Icon";

function CandidatePicker({ nightId, existing, onAdded }: { nightId: number; existing: Set<string>; onAdded: () => void }) {
  const { settings } = useSettings();
  const [q, setQ] = useState("");
  const { data: todo = [] } = useQuery({ queryKey: ["watchlist", "todo"], queryFn: () => listWatchlist("todo") });
  const { data: found = [], isFetching } = useQuery({
    queryKey: ["night-search", q, settings],
    enabled: q.length >= 2 && !!settings,
    queryFn: async () => (await searchAll(q, settings!)).flatMap((r) => r.items).filter((i) => i.kind === "movie" || i.kind === "tv" || i.kind === "anime"),
  });
  const pool: MediaItem[] = (q.length >= 2 ? found : todo.filter((t) => t.kind !== "game" && t.kind !== "manga")).filter(
    (i) => !existing.has(repo.refOf(i)),
  );
  return (
    <div className="stack">
      <input type="search" placeholder="Chercher un film à proposer…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Chercher un film à proposer" />
      <p className="muted" style={{ margin: 0 }}>{q.length >= 2 ? (isFetching ? "Recherche…" : "Résultats") : "Depuis ta watchlist « À voir »"}</p>
      <div className="stack" style={{ gap: 6, maxHeight: 280, overflowY: "auto" }}>
        {pool.slice(0, 20).map((i) => (
          <button key={repo.refOf(i)} className="btn" style={{ justifyContent: "space-between" }} onClick={async () => { await repo.addCandidate(nightId, i); onAdded(); }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{i.title} {i.year && <span className="muted">({i.year})</span>}</span>
            <Icon name="plus" size={16} />
          </button>
        ))}
        {pool.length === 0 && <span className="muted">Rien à proposer.</span>}
      </div>
    </div>
  );
}

export function NightDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, refetch } = useQuery({
    queryKey: ["night", id],
    queryFn: async () => {
      const [night, guests, candidates, votes] = await Promise.all([repo.getNight(id), repo.listGuests(id), repo.listCandidates(id), repo.listVotes(id)]);
      return { night, guests, candidates, votes };
    },
  });
  const [guest, setGuest] = useState("");
  const [editing, setEditing] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const refresh = async () => {
    await refetch();
    await qc.invalidateQueries({ queryKey: ["nights"] });
  };

  if (!data) return <section className="page"><p className="muted">Chargement…</p></section>;
  const { night, guests, candidates, votes } = data;
  if (!night) return <section className="page"><p className="muted">Soirée introuvable.</p></section>;

  const results = tally(candidates, votes);
  const leaders = results.filter((r) => r.leader);
  const voteOf = (g: string) => votes.find((v) => v.guest === g)?.ref ?? "";
  const titleOf = (ref: string) => candidates.find((c) => c.ref === ref)?.title ?? ref;

  const exportIcs = async () => {
    const path = await save({ defaultPath: `soiree-${night.id}.ics`, filters: [{ name: "Agenda", extensions: ["ics"] }] });
    if (!path) return;
    try {
      await writeTextFile(path, toIcs(night, candidates));
      setExported(path);
      setExportError(null);
    } catch (e) {
      setExported(null);
      setExportError(`Impossible d'enregistrer le fichier : ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <section className="page" style={{ maxWidth: 860 }}>
      {editing ? (
        <form
          className="panel stack section"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await repo.updateNight({ id, title: String(f.get("title")), startsAt: new Date(String(f.get("when"))).toISOString(), notes: String(f.get("notes")) });
            setEditing(false);
            await refresh();
          }}
        >
          <input name="title" defaultValue={night.title} aria-label="Nom" required />
          <input name="when" type="datetime-local" defaultValue={toLocalInput(night.startsAt)} aria-label="Date et heure" required />
          <textarea name="notes" defaultValue={night.notes} placeholder="Notes (lieu, à apporter…)" aria-label="Notes" />
          <div className="row">
            <button className="btn btn--primary" type="submit">Enregistrer</button>
            <button className="btn" type="button" onClick={() => setEditing(false)}>Annuler</button>
          </div>
        </form>
      ) : (
        <div className="section">
          <h1>{night.title}</h1>
          <p className="muted" style={{ textTransform: "capitalize" }}>{formatNightDate(night.startsAt)}</p>
          {night.notes && <p>{night.notes}</p>}
          <div className="row">
            <button className="btn" onClick={() => setEditing(true)}>Modifier</button>
            <button className="btn" onClick={exportIcs}><Icon name="calendar" size={18} /> Exporter vers l'agenda</button>
            <button
              className="btn btn--ghost btn--danger"
              onClick={async () => {
                if (!(await confirm("Supprimer cette soirée ?", { title: "Movyx", kind: "warning" }))) return;
                await repo.deleteNight(id);
                await qc.invalidateQueries({ queryKey: ["nights"] });
                navigate("/nights");
              }}
            >
              Supprimer
            </button>
          </div>
          {exported && <p className="muted">Fichier enregistré : {exported}</p>}
          {exportError && <p className="notice notice--error" role="alert">{exportError}</p>}
        </div>
      )}

      {night.chosenItem && (
        <div className="panel section" style={{ borderColor: "var(--accent)" }}>
          <span className="badge">Film choisi</span>
          <h2 style={{ marginTop: 8 }}>{titleOf(night.chosenItem)}</h2>
          <button className="btn btn--ghost" onClick={async () => { await repo.chooseItem(id, null); await refresh(); }}>Changer</button>
        </div>
      )}

      <div className="section">
        <h2>Invités</h2>
        <form
          className="row"
          style={{ flexWrap: "nowrap" }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!guest.trim()) return;
            await repo.addGuest(id, guest.trim());
            setGuest("");
            await refresh();
          }}
        >
          <input placeholder="Prénom" value={guest} onChange={(e) => setGuest(e.target.value)} aria-label="Prénom de l'invité" />
          <button className="btn" type="submit">Ajouter</button>
        </form>
        <div className="chips">
          {guests.map((g) => (
            <span key={g} className="chip" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {g}
              <button className="btn--ghost" style={{ background: "none", border: 0, cursor: "pointer", color: "inherit" }} aria-label={`Retirer ${g}`} onClick={async () => { await repo.removeGuest(id, g); await refresh(); }}>×</button>
            </span>
          ))}
        </div>
      </div>

      <div className="section">
        <h2>Films proposés</h2>
        {candidates.length === 0 ? (
          <p className="muted">Ajoute des films ci-dessous.</p>
        ) : (
          <div className="stack">
            {results.map((r) => (
              <div key={r.ref} className="panel row" style={{ justifyContent: "space-between", borderColor: r.leader ? "var(--accent)" : undefined }}>
                <span>
                  <strong>{titleOf(r.ref)}</strong>{" "}
                  <span className="muted">{r.count} vote{r.count > 1 ? "s" : ""}</span>
                  {r.leader && <span className="badge" style={{ marginLeft: 8 }}>{leaders.length > 1 ? "Égalité" : "En tête"}</span>}
                </span>
                <span className="row" style={{ gap: 6 }}>
                  <button className="btn" onClick={async () => { await repo.chooseItem(id, r.ref); await refresh(); }}>Choisir ce film</button>
                  <button className="btn btn--ghost btn--danger" aria-label={`Retirer ${titleOf(r.ref)}`} onClick={async () => { await repo.removeCandidate(id, r.ref); await refresh(); }}>
                    <Icon name="trash" size={16} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {guests.length > 0 && candidates.length > 0 && (
        <div className="section">
          <h2>Votes</h2>
          <div className="stack">
            {guests.map((g) => (
              <label key={g} className="row" style={{ flexWrap: "nowrap" }}>
                <span style={{ minWidth: 100 }}>{g}</span>
                <select value={voteOf(g)} onChange={async (e) => { await repo.castVote(id, g, e.target.value || null); await refresh(); }}>
                  <option value="">Pas encore voté</option>
                  {candidates.map((c) => <option key={c.ref} value={c.ref}>{c.title}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="section panel">
        <h2>Proposer un film</h2>
        <CandidatePicker nightId={id} existing={new Set(candidates.map((c) => c.ref))} onAdded={refresh} />
      </div>
    </section>
  );
}
