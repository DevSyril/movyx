import { useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Tabs, Select, Table, Button, Space, Typography, Rate, Empty } from "antd";
import type { ColumnType } from "antd/es/table";
type TableColumn<T> = ColumnType<T>;
import { listWatchlist, removeEntry, setProgress, setRating, type WatchEntry } from "../watchlist/repo";
import { formatProgress, nextProgress, STATUS_LABEL, type WatchStatus } from "../watchlist/progress";
import { KIND_LABEL, type MediaKind } from "../media/types";
import { titlePath } from "../components/MediaCard";
import { Icon } from "../components/Icon";

const { Text } = Typography;

const TABS: WatchStatus[] = ["todo", "watching", "done"];
const KINDS: (MediaKind | "all")[] = ["all", "movie", "tv", "anime", "manga", "game"];
const HAS_UNITS: MediaKind[] = ["tv", "anime", "manga"];

const columns: TableColumn<WatchEntry>[] = [
  {
    title: "Titre",
    key: "title",
    dataIndex: "title",
    sorter: (a: WatchEntry, b: WatchEntry) => a.title.localeCompare(b.title),
    render: (_: unknown, entry: WatchEntry) => (
      <Link to={titlePath(entry)} style={{ textDecoration: "none", color: "inherit" }}>
        <Text strong>{entry.title}</Text>
      </Link>
    ),
  },
  {
    title: "Type / Année",
    key: "kind",
    dataIndex: "kind",
    sorter: (a: WatchEntry, b: WatchEntry) => a.kind.localeCompare(b.kind) || String(a.year ?? "").localeCompare(String(b.year ?? "")),
    render: (_: unknown, entry: WatchEntry) => (
      <Text type="secondary">{[KIND_LABEL[entry.kind], entry.year].filter(Boolean).join(" · ")}</Text>
    ),
  },
  {
    title: "Progression",
    key: "progress",
    dataIndex: "progress",
    sorter: (a: WatchEntry, b: WatchEntry) => a.progress - b.progress,
    render: (_: unknown, entry: WatchEntry) => {
      if (!HAS_UNITS.includes(entry.kind)) return <Text type="secondary">—</Text>;
      return (
        <Space>
          <Button type="text" icon={<Icon name="minus" />} aria-label="Reculer d'un" onClick={async () => { const n = nextProgress(entry, -1); await setProgress(entry, n.progress, n.status); }} />
          <Text style={{ minWidth: 64, textAlign: "center" }}>{formatProgress(entry.progress, entry.total)}</Text>
          <Button type="text" icon={<Icon name="plus" />} aria-label="Avancer d'un" onClick={async () => { const n = nextProgress(entry, 1); await setProgress(entry, n.progress, n.status); }} />
        </Space>
      );
    },
  },
  {
    title: "Note",
    key: "rating",
    dataIndex: "rating",
    sorter: (a: WatchEntry, b: WatchEntry) => (a.rating ?? 0) - (b.rating ?? 0),
    render: (_: unknown, entry: WatchEntry) => (
      <Rate
        count={10}
        value={entry.rating ?? 0}
        allowHalf={false}
        onChange={async (value) => { await setRating(entry, value || null); }}
        tooltips={Array.from({ length: 10 }, (_, i) => `${i + 1}/10`)}
        character={<Icon name="star" />}
      />
    ),
  },
  {
    title: "Actions",
    key: "actions",
    dataIndex: "actions",
    render: (_: unknown, entry: WatchEntry) => (
      <Button type="text" danger icon={<Icon name="trash" />} aria-label="Retirer" onClick={async () => { await removeEntry(entry); }} />
    ),
  },
];

export function WatchlistPage() {
  const [tab, setTab] = useState<WatchStatus>("todo");
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const { data = [], isLoading } = useQuery({ queryKey: ["watchlist", tab], queryFn: () => listWatchlist(tab) });
  const items = data.filter((e) => kind === "all" || e.kind === kind);

  return (
    <div style={{ maxWidth: 1000, margin: "0 auto" }}>
      <h1>Watchlist</h1>
      <Tabs
        defaultActiveKey="todo"
        activeKey={tab}
        onChange={(key: string) => setTab(key as WatchStatus)}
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
      {items.length === 0 && !isLoading ? (
        <Empty
          description={
            <>
              Rien ici pour l'instant. <Link to="/search" style={{ color: "var(--accent)" }}>Chercher un titre</Link>
            </>
          }
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : (
        <Table
          columns={columns}
          dataSource={items}
          rowKey={(entry) => `${entry.source}:${entry.kind}:${entry.id}`}
          pagination={{ pageSize: 10, showSizeChanger: true }}
          loading={isLoading}
        />
      )}
    </div>
  );
}
