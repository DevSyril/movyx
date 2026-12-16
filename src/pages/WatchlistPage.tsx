import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs, Select, List, Button, Space, Typography, Card } from "antd";
import { listWatchlist, removeEntry, setProgress, setRating, type WatchEntry } from "../watchlist/repo";
import { formatProgress, nextProgress, STATUS_LABEL, type WatchStatus } from "../watchlist/progress";
import { KIND_LABEL, type MediaKind } from "../media/types";
import { titlePath } from "../components/MediaCard";
import { Icon } from "../components/Icon";

const { Text } = Typography;

const TABS: WatchStatus[] = ["todo", "watching", "done"];
const KINDS: (MediaKind | "all")[] = ["all", "movie", "tv", "anime", "manga", "game"];
const HAS_UNITS: MediaKind[] = ["tv", "anime", "manga"];

function WatchlistRow({ entry, onChange }: { entry: WatchEntry; onChange: () => void }) {
  const step = async (delta: 1 | -1) => {
    const n = nextProgress(entry, delta);
    await setProgress(entry, n.progress, n.status);
    onChange();
  };

  return (
    <Card
      style={{ display: "flex", alignItems: "flex-start", gap: 16 }}
      cover={<Link to={titlePath(entry)} style={{ width: 80 }}>{entry.poster ? <img src={entry.poster} alt="" loading="lazy" /> : <div style={{ width: 80, height: 120, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-raised)" }}><Text type="secondary">{KIND_LABEL[entry.kind]}</Text></div>}</Link>}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link to={titlePath(entry)} style={{ textDecoration: "none", color: "inherit" }}>
          <Text strong>{entry.title}</Text>
        </Link>
        <Text type="secondary" style={{ display: "block", marginTop: 4 }}>
          {[KIND_LABEL[entry.kind], entry.year].filter(Boolean).join(" · ")}
        </Text>
        <Space wrap style={{ marginTop: 8 }}>
          {HAS_UNITS.includes(entry.kind) && (
            <Space>
              <Button type="text" icon={<Icon name="minus" />} aria-label="Reculer d'un" onClick={() => step(-1)} />
              <Text style={{ minWidth: 64, textAlign: "center" }}>{formatProgress(entry.progress, entry.total)}</Text>
              <Button type="text" icon={<Icon name="plus" />} aria-label="Avancer d'un" onClick={() => step(1)} />
            </Space>
          )}
          <Select
            style={{ width: 100 }}
            placeholder="Note"
            value={entry.rating ?? undefined}
            onChange={async (value) => { await setRating(entry, value ? Number(value) : null); onChange(); }}
            options={Array.from({ length: 10 }, (_, i) => i + 1).map((n) => ({ label: `${n}/10`, value: String(n) }))}
          />
          <Button type="text" danger icon={<Icon name="trash" />} aria-label="Retirer" onClick={async () => { await removeEntry(entry); onChange(); }} />
        </Space>
      </div>
    </Card>
  );
}

export function WatchlistPage() {
  const [tab, setTab] = useState<WatchStatus>("todo");
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["watchlist", tab], queryFn: () => listWatchlist(tab) });
  const items = data.filter((e) => kind === "all" || e.kind === kind);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("watch") });

  return (
    <div style={{ maxWidth: 1000, margin: "0 auto" }}>
      <h1>Watchlist</h1>
      <Tabs
        defaultActiveKey="todo"
        activeKey={tab}
        onChange={setTab}
        items={TABS.map((t) => ({ key: t, label: STATUS_LABEL[t] }))}
        style={{ marginBottom: 16 }}
      />
      <Select
        style={{ width: 200, marginBottom: 16 }}
        value={kind}
        onChange={(value) => setKind(value as MediaKind | "all")}
        options={KINDS.map((k) => ({ label: k === "all" ? "Tous les types" : KIND_LABEL[k], value: k }))}
        placeholder="Type"
      />
      {items.length === 0 ? (
        <Card>
          <Text type="secondary">
            Rien ici pour l'instant. <Link to="/search" style={{ color: "var(--accent)" }}>Chercher un titre</Link>
          </Text>
        </Card>
      ) : (
        <List
          dataSource={items}
          renderItem={(entry) => <WatchlistRow key={`${entry.source}:${entry.kind}:${entry.id}`} entry={entry} onChange={refresh} />}
        />
      )}
    </div>
  );
}
