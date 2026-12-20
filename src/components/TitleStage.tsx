import { useEffect, useRef, useState } from "react";
import { Select, Spin } from "antd";
import type { StreamLanguage, StreamSource } from "../plugins/types";
import { Icon } from "./Icon";
import { LanguageFlag, languageName } from "./LanguageFlag";
import { VideoPlayer } from "./VideoPlayer";
import { trackEmbeddedPlayer, type PlaybackTracking } from "../history/embedded";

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
  /** Where to start the video, and who to tell its position. */
  tracking?: PlaybackTracking;
  /** What is playing (the episode): the player starts afresh when it changes. */
  playId?: string;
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
  const { title, cover, blurCover, info, playing, onClose, streams, current, onSelect, isLoading = false, episodes, download, downloadOptions, tracking, playId } = props;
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
          <VideoPlayer key={`${playId}|${current.stream.url}`} source={current.stream} fill tracking={tracking} />
        ) : current ? (
          <EmbeddedPlayer key={`${playId}|${current.stream.url}`} stream={current.stream} title={`${title} — ${current.sourceName}`} tracking={tracking} />
        ) : (
          <div className="title-stage__empty">
            {isLoading && <Spin size="large" />}
            <span className="fine">{isLoading ? "Recherche des lecteurs…" : "Aucun lecteur disponible."}</span>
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
          <span className="stage-panel__toggle-label">{episodes ? "Épisodes et lecteur" : "Lecteur et téléchargement"}</span>
        </button>
        <div className="stage-panel__body" inert={!panelOpen}>
          <button type="button" className="stage-panel__back" onClick={onClose}>
            <Icon name="close" size={16} /> Infos
          </button>
          {(streams.length > 0 || isLoading) && (
            <div className="stage-panel__section">
              <h3 className="stage-panel__label">Lecteur</h3>
              <Select
                aria-label="Lecteur"
                value={current?.stream.url}
                placeholder={isLoading ? "Recherche des lecteurs…" : "Aucun lecteur"}
                loading={isLoading}
                onChange={(url: string) => {
                  const s = streams.find((x) => x.stream.url === url);
                  if (s) onSelect(s);
                }}
                options={playerOptions(streams)}
                labelRender={({ value }) => {
                  const s = streams.find((x) => x.stream.url === value);
                  return s ? <StreamName name={streamLabel(s)} language={s.stream.language} /> : null;
                }}
                getPopupContainer={(el) => el.parentElement ?? document.body}
                style={{ width: "100%" }}
              />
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

/** A site's own player. The position goes through the script injected in it, in the app only. */
function EmbeddedPlayer({ stream, title, tracking }: { stream: StreamSource; title: string; tracking?: PlaybackTracking }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(tracking);
  latest.current = tracking;
  useEffect(
    () =>
      trackEmbeddedPlayer(() => frame.current?.contentWindow, {
        resumeAt: () => (latest.current ? latest.current.resumeAt() : 0),
        onProgress: (p) => latest.current?.onProgress(p),
      }),
    [],
  );
  return (
    <iframe
      ref={frame}
      src={stream.url}
      title={title}
      allow="encrypted-media; autoplay *; fullscreen *; picture-in-picture"
      allowFullScreen
      referrerPolicy={stream.noReferrer ? "no-referrer" : "origin"}
    />
  );
}

const TYPE_LABEL: Record<StreamSource["type"], string> = { iframe: "", hls: " (HLS)", mp4: " (MP4)", dash: " (DASH)" };

/** The player's own name; the site it was found on only when it has none. */
const streamLabel = ({ sourceName, stream }: StageStream) =>
  `${stream.label ?? `${sourceName} · ${stream.quality}`}${TYPE_LABEL[stream.type]}`;

const StreamName = ({ name, language }: { name: string; language?: StreamLanguage }) => (
  <span className="stream-name">
    <span className="stream-name__text">{name}</span>
    <LanguageFlag language={language} />
  </span>
);

const playerOptions = (streams: StageStream[]) =>
  streams.map((s) => {
    const name = streamLabel(s);
    return {
      value: s.stream.url,
      label: <StreamName name={name} language={s.stream.language} />,
      title: `${name} – ${languageName(s.stream.language)}`,
    };
  });
