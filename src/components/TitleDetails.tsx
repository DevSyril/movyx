import { useState } from "react";
import type { MediaDetails, Person } from "../media/types";
import { Rail } from "./Rail";

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

function PersonCard({ person }: { person: Person }) {
  const [broken, setBroken] = useState(false); // no photo without network
  return (
    <li className="person">
      <div className="person__photo">
        {person.photo && !broken ? (
          <img src={person.photo} alt="" loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <span aria-hidden="true">{initials(person.name)}</span>
        )}
      </div>
      <span className="person__name">{person.name}</span>
      {person.role && <span className="person__role">{person.role}</span>}
    </li>
  );
}

/** Under the cover of a title page: who is in it, and its technical sheet. */
export function TitleDetails({ item }: { item: MediaDetails }) {
  // Absent from sheets saved for offline before these existed.
  const { cast = [], facts = [] } = item;
  if (cast.length === 0 && facts.length === 0) return null;
  return (
    <div className="title-details">
      {cast.length > 0 && (
        <Rail title={item.source === "anilist" ? "Personnages" : "Distribution"}>
          <ul className="rail__track person-track" tabIndex={0}>
            {cast.map((p, i) => <PersonCard key={`${p.name}:${i}`} person={p} />)}
          </ul>
        </Rail>
      )}
      {facts.length > 0 && (
        <section aria-label="Fiche technique">
          <h2 className="rail__title">Fiche technique</h2>
          <dl className="facts">
            {facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
