import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createNight, listNights } from "../nights/repo";
import { formatNightDate } from "../nights/format";
import type { Night } from "../nights/types";

function NightList({ nights }: { nights: Night[] }) {
  return (
    <div className="stack">
      {nights.map((n) => (
        <Link key={n.id} to={`/nights/${n.id}`} className="panel" style={{ textDecoration: "none", display: "block" }}>
          <strong>{n.title}</strong>
          <div className="muted" style={{ textTransform: "capitalize" }}>{formatNightDate(n.startsAt)}</div>
        </Link>
      ))}
    </div>
  );
}

export function NightsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["nights"], queryFn: listNights });
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const now = Date.now();
  const upcoming = data.filter((n) => new Date(n.startsAt).getTime() >= now - 4 * 3600_000);
  const past = data.filter((n) => !upcoming.includes(n)).reverse();

  return (
    <section className="page" style={{ maxWidth: 760 }}>
      <h1>Soirées ciné</h1>
      <form
        className="panel stack section"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || !when) return;
          const id = await createNight({ title: title.trim(), startsAt: new Date(when).toISOString(), notes: "" });
          await qc.invalidateQueries({ queryKey: ["nights"] });
          navigate(`/nights/${id}`);
        }}
      >
        <h2>Nouvelle soirée</h2>
        <input placeholder="Nom de la soirée (ex. Nuit SF chez Léa)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Nom de la soirée" />
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Date et heure" />
        <div>
          <button className="btn btn--primary" type="submit" disabled={!title.trim() || !when}>Créer</button>
        </div>
      </form>
      <div className="section">
        <h2>À venir</h2>
        {upcoming.length ? <NightList nights={upcoming} /> : <p className="muted">Aucune soirée prévue.</p>}
      </div>
      {past.length > 0 && (
        <div className="section">
          <h2>Passées</h2>
          <NightList nights={past} />
        </div>
      )}
    </section>
  );
}
