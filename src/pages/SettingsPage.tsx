import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, useSettings, type Settings } from "../lib/settings";
import { ExternalLink } from "../components/ExternalLink";

const KEYS: { field: keyof Settings; label: string; help: string; url: string }[] = [
  { field: "tmdbKey", label: "Clé TMDB (films, séries, émissions)", help: "Gratuite, compte TMDB → Paramètres → API.", url: "https://www.themoviedb.org/settings/api" },
  { field: "rawgKey", label: "Clé RAWG (jeux vidéo)", help: "Gratuite, compte RAWG → API.", url: "https://rawg.io/apidocs" },
  { field: "footballKey", label: "Clé football-data.org (foot)", help: "Gratuite, reçue par e-mail après inscription.", url: "https://www.football-data.org/client/register" },
];

const REGIONS = [
  { code: "FR", label: "France" },
  { code: "BE", label: "Belgique" },
  { code: "CH", label: "Suisse" },
  { code: "CA", label: "Canada" },
];

export function SettingsPage() {
  const { settings, save } = useSettings();
  const [form, setForm] = useState<Settings>(DEFAULT_SETTINGS);
  const [shown, setShown] = useState<Partial<Record<keyof Settings, boolean>>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const update = (field: keyof Settings, value: string) => {
    setForm((f) => ({ ...f, [field]: value.trim() }));
    setSaved(false);
  };

  return (
    <section className="page" style={{ maxWidth: 640 }}>
      <h1>Réglages</h1>
      <p className="muted">
        Les clés restent sur cet appareil. AniList (animes, mangas) ne demande pas de clé.
      </p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await save(form);
          setSaved(true);
        }}
      >
        {KEYS.map((k) => (
          <label key={k.field} className="stack" style={{ gap: 6 }}>
            <strong>{k.label}</strong>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input
                type={shown[k.field] ? "text" : "password"}
                value={form[k.field]}
                onChange={(e) => update(k.field, e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="btn"
                onClick={() => setShown((s) => ({ ...s, [k.field]: !s[k.field] }))}
              >
                {shown[k.field] ? "Masquer" : "Afficher"}
              </button>
            </div>
            <span className="muted" style={{ fontSize: "0.85rem" }}>
              {k.help}{" "}
              <ExternalLink href={k.url}>
                Obtenir une clé
              </ExternalLink>
            </span>
          </label>
        ))}
        <label className="stack" style={{ gap: 6 }}>
          <strong>Pays pour « Où regarder »</strong>
          <select value={form.region} onChange={(e) => update("region", e.target.value)}>
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <button type="submit" className="btn btn--primary">
            Enregistrer
          </button>
          {saved && <span className="muted">Enregistré.</span>}
        </div>
      </form>
      <p className="attribution">
        Données fournies par TMDB. Disponibilités : JustWatch. Animes et mangas : AniList. Jeux : RAWG.
        Football : football-data.org. Movyx n'est ni approuvé ni certifié par ces services.
      </p>
    </section>
  );
}
