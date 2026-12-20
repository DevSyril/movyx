import { Select, InputNumber } from "antd";
import type { Season } from "../media/types";
import { Icon } from "./Icon";

export interface EpisodeRef {
  season: number;
  episode: number;
}

interface EpisodePickerProps {
  /** Séries: the seasons list. Animes: omit and pass `totalEpisodes`. */
  seasons?: Season[];
  /** Single-season count (animes); null = unknown, free number input. */
  totalEpisodes?: number | null;
  value: EpisodeRef;
  onChange: (v: EpisodeRef) => void;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const seasonList = (seasons: Season[] | undefined, totalEpisodes: number | null | undefined): Season[] =>
  seasons && seasons.length > 0 ? seasons : [{ number: 1, name: "Saison 1", episodes: totalEpisodes ?? 0 }];

/** The episode after `value`, crossing season boundaries; null after the last one. */
export function nextEpisode(seasons: Season[] | undefined, totalEpisodes: number | null | undefined, value: EpisodeRef): EpisodeRef | null {
  const list = seasonList(seasons, totalEpisodes);
  const idx = Math.max(0, list.findIndex((s) => s.number === value.season));
  const count = list[idx].episodes; // 0 = unknown
  if (count === 0 || value.episode < count) return { season: list[idx].number, episode: value.episode + 1 };
  return idx < list.length - 1 ? { season: list[idx + 1].number, episode: 1 } : null;
}

/** Season + episode selector with previous/next, crossing season boundaries. */
export function EpisodePicker({ seasons, totalEpisodes, value, onChange }: EpisodePickerProps) {
  const list = seasonList(seasons, totalEpisodes);
  const idx = Math.max(0, list.findIndex((s) => s.number === value.season));
  const season = list[idx];
  const count = season.episodes; // 0 = unknown

  const prev: EpisodeRef | null =
    value.episode > 1
      ? { season: season.number, episode: value.episode - 1 }
      : idx > 0
        ? { season: list[idx - 1].number, episode: Math.max(1, list[idx - 1].episodes) }
        : null;
  const next = nextEpisode(seasons, totalEpisodes, value);

  return (
    <div className="episode-picker stage-panel__section">
      <h3 className="stage-panel__label">Épisodes</h3>
      {list.length > 1 && (
        <Select
          aria-label="Saison"
          value={season.number}
          onChange={(n: number) => onChange({ season: n, episode: 1 })}
          options={list.map((s) => ({ value: s.number, label: s.name }))}
          getPopupContainer={(el) => el.parentElement ?? document.body}
          style={{ width: "100%" }}
        />
      )}

      {count > 0 ? (
        <div className="episode-picker__grid" role="group" aria-label={`Épisodes de ${season.name}`}>
          {range(count).map((n) => (
            <button
              key={n}
              type="button"
              className="episode-picker__ep"
              aria-label={`Épisode ${n}`}
              aria-pressed={n === value.episode}
              onClick={() => onChange({ season: season.number, episode: n })}
            >
              {n}
            </button>
          ))}
        </div>
      ) : (
        <InputNumber
          aria-label="Épisode"
          min={1}
          value={value.episode}
          prefix="Épisode"
          onChange={(n) => n && onChange({ season: season.number, episode: n })}
          style={{ width: "100%" }}
        />
      )}

      <div className="episode-picker__steps">
        <button
          type="button"
          className="episode-picker__step"
          aria-label="Épisode précédent"
          disabled={!prev}
          onClick={() => prev && onChange(prev)}
        >
          <Icon name="chevron-left" size={16} /> Préc.
        </button>
        <span className="fine">
          {list.length > 1 ? `S${season.number} · ` : ""}É{value.episode}
        </span>
        <button
          type="button"
          className="episode-picker__step"
          aria-label="Épisode suivant"
          disabled={!next}
          onClick={() => next && onChange(next)}
        >
          Suiv. <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </div>
  );
}
