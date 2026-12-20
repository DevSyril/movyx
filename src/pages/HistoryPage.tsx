import { Button, Empty, message, Popconfirm, Progress, Tag, Typography } from "antd";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { clearHistory, listHistory, removeFromHistory, type HistoryEntry } from "../history/repo";
import { episodeLabel, formatTime, resumePath } from "../history/resume";
import { KIND_LABEL } from "../media/types";
import { titlePath } from "../components/MediaCard";
import { Icon } from "../components/Icon";
import { Loader } from "../components/Loader";

const { Title } = Typography;

const dateLabel = (iso: string) => new Date(iso).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function HistoryPage() {
  const queryClient = useQueryClient();
  const { data: entries = [], isLoading, error } = useQuery({ queryKey: ["history", "all"], queryFn: listHistory });

  const change = async (action: () => Promise<void>) => {
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["history"] });
    } catch (err) {
      message.error(`Suppression impossible : ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const renderItem = (e: HistoryEntry) => {
    const episode = episodeLabel(e.episode);
    const name = [e.title, episode].filter(Boolean).join(" ");
    const sheet = titlePath(e) + (e.episode ? `?s=${e.episode.season}&e=${e.episode.episode}` : "");
    return (
      <li key={`${e.source}:${e.kind}:${e.id}:${episode ?? ""}`} className="dl-item">
        <div className="dl-item__poster">{e.poster ? <img src={e.poster} alt="" loading="lazy" /> : <Icon name="play" size={20} />}</div>
        <div className="dl-item__body">
          <div className="dl-item__head">
            <span className="dl-item__title">
              <Link to={sheet}>{[e.title, episode].filter(Boolean).join(" · ")}</Link>
            </span>
            {e.finished && <Tag color="green">Vu</Tag>}
          </div>
          <span className="dl-item__meta">{[KIND_LABEL[e.kind], e.year, dateLabel(e.watchedAt)].filter(Boolean).join(" · ")}</span>
          {!e.finished && (
            <div className="dl-item__progress">
              <Progress percent={(e.position / e.duration) * 100} strokeWidth={6} showInfo={false} size="small" status="normal" />
              <div className="dl-item__bytes">
                <span>{formatTime(e.position)} / {formatTime(e.duration)}</span>
              </div>
            </div>
          )}
          <div className="dl-item__actions">
            <Link to={resumePath(e, { episode: e.episode, position: e.position })}>
              <Button size="small" type={e.finished ? "default" : "primary"} icon={<Icon name="play" size={16} />} tabIndex={-1}>
                {e.finished ? "Revoir" : "Reprendre"}
              </Button>
            </Link>
            <Button
              size="small"
              type="text"
              danger
              icon={<Icon name="trash" size={16} />}
              aria-label={`Retirer ${name} de l'historique`}
              title="Retirer de l'historique"
              onClick={() => change(() => removeFromHistory(e))}
            />
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="page">
      <div className="page-head">
        <Title level={2} style={{ margin: 0 }}>Historique</Title>
        {entries.length > 0 && (
          <Popconfirm
            title="Effacer tout l'historique ?"
            description="Les positions de reprise seront perdues."
            okText="Effacer"
            cancelText="Garder"
            okButtonProps={{ danger: true }}
            onConfirm={() => change(clearHistory)}
          >
            <Button type="text" danger icon={<Icon name="trash" size={16} />}>Tout effacer</Button>
          </Popconfirm>
        )}
      </div>
      {isLoading ? (
        <Loader label="Chargement de l'historique…" />
      ) : entries.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={error ? "L'historique est disponible dans l'application" : "Ce que tu regardes apparaîtra ici"}
        />
      ) : (
        <ul className="dl-list">{entries.map(renderItem)}</ul>
      )}
    </div>
  );
}
