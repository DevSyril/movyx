import { useState } from "react";
import { Select, Spin } from "antd";
import type { StreamSource } from "../plugins/types";
import { Icon } from "./Icon";
import { VideoPlayer } from "./VideoPlayer";
import { Loader } from "./Loader";

export interface StageStream {
  sourceId: string;
  sourceName: string;
  stream: StreamSource;
}

interface TitleStageProps {
  title: string;
  /** Cover image (backdrop, or poster blurred when `blurCover`). */
  cover?: string;
  blurCover?: boolean;
  /** Title, meta, synopsis and actions shown over the cover. */
  info: React.ReactNode;
  /** Player on: the cover and info give way to the embedded player. */
  playing: boolean;
  onClose: () => void;
  streams: StageStream[];
  current: StageStream | undefined;
  onSelect: (s: StageStream) => void;
  isLoading?: boolean;
  /** Episode controls, shown in the side panel over the player. */
  episodes?: React.ReactNode;
  /** Download control floating on the player. */
  download?: DownloadAction;
  /** Shown in the side panel, under the source (the download quality). */
  downloadOptions?: React.ReactNode;
  /** Address to load for the current embedded player, when it carries options. */
  embedUrl?: string;
  /** Audio language control, shown in the side panel. */
  language?: React.ReactNode;
  /** Set while the player reloads (language change): shown on a loader over it. */
  reloading?: string;
}

export interface DownloadAction {
  onClick: () => void;
  disabled: boolean;
  busy: boolean;
  /** Accessible name and tooltip, e.g. "Télécharger (movy.sx · 1080p)" or why it is unavailable. */
  label: string;
}

/**
 * Full-viewport stage at the top of a title page: first a cover (image under a
 * gradient, with the title's info); once playing, the embedded player with a
 * collapsible side panel for episodes and players.
 */
export function TitleStage(props: TitleStageProps) {
  const { title, cover, blurCover, info, playing, onClose, streams, current, onSelect, isLoading = false, episodes, download, downloadOptions, embedUrl, language, reloading } = props;
  const [panelOpen, setPanelOpen] = useState(true);

  if (!playing) {
    return (
      <section id="title-stage" className="title-stage" aria-label={title}>
        {cover && <img className={"title-stage__cover" + (blurCover ? " title-stage__cover--blur" : "")} src={cover} alt="" />}
        <div className="title-stage__info">{info}</div>
      </section>
    );
  }

  return (
    <section id="title-stage" className="title-stage title-stage--playing" aria-label="Lecteur">
      <div className="title-stage__screen">
        {current && current.stream.type !== "iframe" ? (
          <VideoPlayer key={current.stream.url} source={current.stream} fill />
        ) : current ? (
          <iframe
            key={embedUrl ?? current.stream.url}
            src={embedUrl ?? current.stream.url}
            title={`${title} — ${current.sourceName}`}
            allow="encrypted-media; autoplay *; fullscreen *; picture-in-picture"
            allowFullScreen
            referrerPolicy="origin"
          />
        ) : (
          <div className="title-stage__empty">
            {isLoading && <Spin size="large" />}
            <span className="fine">{isLoading ? "Recherche des sources…" : "Aucune source disponible."}</span>
          </div>
        )}
        {reloading && (
          <div className="title-stage__reloading">
            <Loader label={reloading} compact />
          </div>
        )}
      </div>

      {download && (
        <button
          type="button"
          className="title-stage__download"
          aria-label={download.label}
          title={download.label}
          disabled={download.disabled || download.busy}
          onClick={download.onClick}
        >
          {download.busy ? <Spin size="small" /> : <Icon name="download" size={22} />}
        </button>
      )}

      <aside className={"stage-panel" + (panelOpen ? "" : " stage-panel--closed")} aria-label="Contrôles du lecteur">
        <button
          type="button"
          className="stage-panel__toggle"
          aria-label={panelOpen ? "Rabattre le panneau" : "Ouvrir le panneau"}
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((o) => !o)}
        >
          <Icon name={panelOpen ? "chevron-left" : "chevron-right"} size={18} />
          {/* Phone only: the panel sits under the video and folds down behind this bar. */}
          <span className="stage-panel__toggle-label">{episodes ? "Épisodes et source" : "Source et téléchargement"}</span>
        </button>
        <div className="stage-panel__body" inert={!panelOpen}>
          <button type="button" className="stage-panel__back" onClick={onClose}>
            <Icon name="close" size={16} /> Infos
          </button>
          {(streams.length > 0 || isLoading) && (
            <div className="stage-panel__section">
              <h3 className="stage-panel__label">Source</h3>
              <Select
                aria-label="Source"
                value={current?.stream.url}
                placeholder={isLoading ? "Recherche des sources…" : "Aucune source"}
                loading={isLoading}
                onChange={(url: string) => {
                  const s = streams.find((x) => x.stream.url === url);
                  if (s) onSelect(s);
                }}
                options={groupBySource(streams)}
                labelRender={({ value }) => {
                  const s = streams.find((x) => x.stream.url === value);
                  return s ? `${s.sourceName} · ${streamLabel(s.stream)}` : null;
                }}
                getPopupContainer={(el) => el.parentElement ?? document.body}
                style={{ width: "100%" }}
              />
            </div>
          )}
          {language && (
            <div className="stage-panel__section">
              <h3 className="stage-panel__label">Langue</h3>
              <div className="stage-panel__quality">{language}</div>
            </div>
          )}
          {downloadOptions && (
            <div className="stage-panel__section">
              <h3 className="stage-panel__label">Qualité de téléchargement</h3>
              <div className="stage-panel__quality">{downloadOptions}</div>
            </div>
          )}
          {episodes}
        </div>
      </aside>
    </section>
  );
}

const TYPE_LABEL: Record<StreamSource["type"], string> = { iframe: "intégré", hls: "HLS", mp4: "MP4", dash: "DASH" };

const streamLabel = (s: StreamSource) => `${s.quality} (${TYPE_LABEL[s.type]})`;

function groupBySource(streams: StageStream[]) {
  const groups = new Map<string, { label: string; options: { value: string; label: string }[] }>();
  for (const s of streams) {
    const g = groups.get(s.sourceId) ?? { label: s.sourceName, options: [] };
    g.options.push({ value: s.stream.url, label: streamLabel(s.stream) });
    groups.set(s.sourceId, g);
  }
  return [...groups.values()];
}
