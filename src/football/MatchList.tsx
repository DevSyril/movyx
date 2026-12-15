import type { Match } from "./footballData";
import { isFinished } from "./footballData";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function MatchRow({ m }: { m: Match }) {
  const done = isFinished(m);
  return (
    <div className="match">
      <span className="match__date muted">{fmt(m.utcDate)}</span>
      <span className="match__team match__team--home">
        {m.home.name}
        {m.home.crest && <img src={m.home.crest} alt="" width={20} height={20} />}
      </span>
      <span className="match__score">{done ? `${m.score.home ?? "-"} – ${m.score.away ?? "-"}` : "vs"}</span>
      <span className="match__team">
        {m.away.crest && <img src={m.away.crest} alt="" width={20} height={20} />}
        {m.away.name}
      </span>
      <span className="match__comp muted">{m.competition}</span>
    </div>
  );
}
