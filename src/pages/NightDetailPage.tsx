import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { confirm, save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { Form, Input, Button, Card, List, Typography, Space, Tag, Select, Alert, Divider, DatePicker } from "antd";
import * as repo from "../nights/repo";
import { tally } from "../nights/vote";
import { toIcs } from "../nights/ics";
import { formatNightDate, toLocalInput } from "../nights/format";
import { listWatchlist } from "../watchlist/repo";
import { searchAll } from "../media/search";
import { useSettings } from "../lib/settings";
import type { MediaItem } from "../media/types";
import { Icon } from "../components/Icon";

const { Text } = Typography;

function CandidatePicker({ nightId, existing, onAdded }: { nightId: number; existing: Set<string>; onAdded: () => void }) {
  const { settings } = useSettings();
  const [q, setQ] = useState("");
  const { data: todo = [] } = useQuery({ queryKey: ["watchlist", "todo"], queryFn: () => listWatchlist("todo") });
  const { data: found = [], isFetching } = useQuery({
    queryKey: ["night-search", q, settings],
    enabled: q.length >= 2 && !!settings,
    queryFn: async () => (await searchAll(q, settings!)).flatMap((r) => r.items).filter((i) => i.kind === "movie" || i.kind === "tv" || i.kind === "anime"),
  });
  const pool: MediaItem[] = (q.length >= 2 ? found : todo.filter((t) => t.kind !== "game" && t.kind !== "manga")).filter(
    (i) => !existing.has(repo.refOf(i)),
  );

  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      <Input.Search
        placeholder="Chercher un film à proposer…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Chercher un film à proposer"
        enterButton
        style={{ width: "100%" }}
      />
      <Text type="secondary">{q.length >= 2 ? (isFetching ? "Recherche…" : "Résultats") : "Depuis ta watchlist « À voir »"}</Text>
      <List
        dataSource={pool.slice(0, 20)}
        renderItem={(item) => (
          <List.Item
            actions={[
              <Button type="text" icon={<Icon name="plus" />} onClick={async () => { await repo.addCandidate(nightId, item); onAdded(); }} />
            ]}
          >
            <List.Item.Meta
              title={item.title}
              description={item.year ? <Text type="secondary">({item.year})</Text> : null}
            />
          </List.Item>
        )}
      >
        {pool.length === 0 && <Text type="secondary">Rien à proposer.</Text>}
      </List>
    </Space>
  );
}

function EditForm({ night, onSubmit, onCancel }: { night: { id: number; title: string; startsAt: string; notes: string }; onSubmit: (values: { title: string; when: string; notes: string }) => Promise<void>; onCancel: () => void }) {
  const [form] = Form.useForm();
  
  return (
    <Form form={form} initialValues={{ title: night.title, when: toLocalInput(night.startsAt), notes: night.notes }} onFinish={onSubmit} layout="vertical">
      <Form.Item name="title" label="Nom" rules={[{ required: true }]}>
        <Input />
      </Form.Item>
      <Form.Item name="when" label="Date et heure" rules={[{ required: true }]}>
        <Input type="datetime-local" />
      </Form.Item>
      <Form.Item name="notes" label="Notes">
        <Input.TextArea placeholder="Notes (lieu, à apporter…)" rows={3} />
      </Form.Item>
      <Form.Item>
        <Space>
          <Button type="primary" htmlType="submit">Enregistrer</Button>
          <Button onClick={onCancel}>Annuler</Button>
        </Space>
      </Form.Item>
    </Form>
  );
}

function ChosenItem({ night, onChange, onRefresh }: { night: { chosenItem: string | null; title: string }; onChange: (item: string | null) => Promise<void>; onRefresh: () => Promise<void> }) {
  if (!night.chosenItem) return null;
  return (
    <Card style={{ borderColor: "var(--accent)", marginBottom: 16 }}>
      <Space>
        <Tag color="gold">Film choisi</Tag>
        <Text strong>{night.title}</Text>
        <Button type="text" onClick={async () => { await onChange(null); await onRefresh(); }}>Changer</Button>
      </Space>
    </Card>
  );
}

function GuestsSection({ nightId, guests, onAdd, onRemove, onRefresh }: { nightId: number; guests: string[]; onAdd: (name: string) => Promise<void>; onRemove: (name: string) => Promise<void>; onRefresh: () => Promise<void> }) {
  const [guest, setGuest] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guest.trim()) return;
    await onAdd(guest.trim());
    setGuest("");
    await onRefresh();
  };

  return (
    <Card title="Invités" style={{ marginBottom: 16 }}>
      <Form onFinish={handleSubmit} layout="inline">
        <Form.Item name="guest" label="Prénom" rules={[{ required: true }]}>
          <Input placeholder="Prénom" value={guest} onChange={(e) => setGuest(e.target.value)} style={{ width: 200 }} />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit">Ajouter</Button>
        </Form.Item>
      </Form>
      <Space wrap style={{ marginTop: 12 }}>
        {guests.map((g) => (
          <Tag key={g} closable onClose={async () => { await onRemove(g); await onRefresh(); }} style={{ fontSize: "inherit" }}>
            {g}
          </Tag>
        ))}
      </Space>
    </Card>
  );
}

function CandidatesSection({ nightId, candidates, votes, results, leaders, onChoose, onRemove, onRefresh }: {
  nightId: number;
  candidates: { ref: string; title: string }[];
  votes: { guest: string; ref: string }[];
  results: { ref: string; count: number; leader: boolean }[];
  leaders: { ref: string; count: number; leader: boolean }[];
  onChoose: (ref: string) => Promise<void>;
  onRemove: (ref: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const voteOf = (g: string) => votes.find((v) => v.guest === g)?.ref ?? "";
  const titleOf = (ref: string) => candidates.find((c) => c.ref === ref)?.title ?? ref;

  return (
    <Card title="Films proposés" style={{ marginBottom: 16 }}>
      {candidates.length === 0 ? (
        <Text type="secondary">Ajoute des films ci-dessous.</Text>
      ) : (
        <List
          dataSource={results}
          renderItem={(r) => (
            <List.Item
              style={{ borderColor: r.leader ? "var(--accent)" : undefined }}
              actions={[
                <Button key="choose" onClick={async () => { await onChoose(r.ref); await onRefresh(); }}>Choisir ce film</Button>,
                <Button key="remove" type="text" danger icon={<Icon name="trash" />} aria-label={`Retirer ${titleOf(r.ref)}`} onClick={async () => { await onRemove(r.ref); await onRefresh(); }} />,
              ]}
            >
              <List.Item.Meta
                title={<><strong>{titleOf(r.ref)}</strong> <Text type="secondary">{r.count} vote{r.count > 1 ? "s" : ""}</Text></>}
                description={r.leader && <Tag color={leaders.length > 1 ? "orange" : "gold"}>{leaders.length > 1 ? "Égalité" : "En tête"}</Tag>}
              />
            </List.Item>
          )}
        />
      )}
    </Card>
  );
}

function VotesSection({ guests, candidates, votes, onVote, onRefresh }: { guests: string[]; candidates: { ref: string; title: string }[]; votes: { guest: string; ref: string }[]; onVote: (guest: string, ref: string | null) => Promise<void>; onRefresh: () => Promise<void> }) {
  if (guests.length === 0 || candidates.length === 0) return null;
  const voteOf = (g: string) => votes.find((v) => v.guest === g)?.ref ?? "";

  return (
    <Card title="Votes" style={{ marginBottom: 16 }}>
      <List
        dataSource={guests}
        renderItem={(guest) => (
          <List.Item>
            <List.Item.Meta
              title={<strong>{guest}</strong>}
              description={
                <Select
                  value={voteOf(guest) || undefined}
                  onChange={async (value) => { await onVote(guest, value || null); await onRefresh(); }}
                  options={[{ label: "Pas encore voté", value: "" }, ...candidates.map((c) => ({ label: c.title, value: c.ref }))]}
                  style={{ width: "100%", maxWidth: 300 }}
                />
              }
            />
          </List.Item>
        )}
      />
    </Card>
  );
}

export function NightDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, refetch } = useQuery({
    queryKey: ["night", id],
    queryFn: async () => {
      const [night, guests, candidates, votes] = await Promise.all([repo.getNight(id), repo.listGuests(id), repo.listCandidates(id), repo.listVotes(id)]);
      return { night, guests, candidates, votes };
    },
  });
  const [guest, setGuest] = useState("");
  const [editing, setEditing] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const refresh = async () => {
    await refetch();
    await qc.invalidateQueries({ queryKey: ["nights"] });
  };

  if (!data) return <div style={{ padding: 24 }}><Text type="secondary">Chargement…</Text></div>;
  const { night, guests, candidates, votes } = data;
  if (!night) return <div style={{ padding: 24 }}><Text type="secondary">Soirée introuvable.</Text></div>;

  const results = tally(candidates, votes);
  const leaders = results.filter((r) => r.leader);

  const exportIcs = async () => {
    const path = await save({ defaultPath: `soiree-${night.id}.ics`, filters: [{ name: "Agenda", extensions: ["ics"] }] });
    if (!path) return;
    try {
      await writeTextFile(path, toIcs(night, candidates));
      setExported(path);
      setExportError(null);
    } catch (e) {
      setExported(null);
      setExportError(`Impossible d'enregistrer le fichier : ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const handleDelete = async () => {
    if (!(await confirm("Supprimer cette soirée ?", { title: "Movyx", kind: "warning" }))) return;
    await repo.deleteNight(id);
    await qc.invalidateQueries({ queryKey: ["nights"] });
    navigate("/nights");
  };

  const handleAddGuest = async (name: string) => {
    await repo.addGuest(id, name);
  };

  const handleRemoveGuest = async (name: string) => {
    await repo.removeGuest(id, name);
  };

  const handleChooseItem = async (ref: string) => {
    await repo.chooseItem(id, ref);
  };

  const handleRemoveCandidate = async (ref: string) => {
    await repo.removeCandidate(id, ref);
  };

  const handleCastVote = async (guestName: string, ref: string | null) => {
    await repo.castVote(id, guestName, ref);
  };

  return (
    <div style={{ maxWidth: 860, margin: "0 auto" }}>
      {editing ? (
        <Card title="Modifier la soirée" style={{ marginBottom: 16 }}>
          <EditForm
            night={night}
            onSubmit={async (values) => {
              await repo.updateNight({ id, title: values.title, startsAt: new Date(values.when).toISOString(), notes: values.notes });
              setEditing(false);
              await refresh();
            }}
            onCancel={() => setEditing(false)}
          />
        </Card>
      ) : (
        <>
          <Card title={night.title} extra={<Space><Button onClick={() => setEditing(true)}>Modifier</Button><Button onClick={exportIcs}><Icon name="calendar" /> Exporter vers l'agenda</Button><Button type="text" danger onClick={handleDelete}>Supprimer</Button></Space>} style={{ marginBottom: 16 }}>
            <Text type="secondary" style={{ textTransform: "capitalize", display: "block", marginBottom: 8 }}>{formatNightDate(night.startsAt)}</Text>
            {night.notes && <Text>{night.notes}</Text>}
            {exported && <Text type="secondary" style={{ display: "block", marginTop: 8 }}>Fichier enregistré : {exported}</Text>}
            {exportError && <Alert message={exportError} type="error" showIcon style={{ marginTop: 8 }} />}
          </Card>

          <ChosenItem night={night} onChange={handleChooseItem} onRefresh={refresh} />

          <GuestsSection
            nightId={id}
            guests={guests}
            onAdd={handleAddGuest}
            onRemove={handleRemoveGuest}
            onRefresh={refresh}
          />

          <CandidatesSection
            nightId={id}
            candidates={candidates}
            votes={votes}
            results={results}
            leaders={leaders}
            onChoose={handleChooseItem}
            onRemove={handleRemoveCandidate}
            onRefresh={refresh}
          />

          <VotesSection
            guests={guests}
            candidates={candidates}
            votes={votes}
            onVote={handleCastVote}
            onRefresh={refresh}
          />

          <Card title="Proposer un film" style={{ marginBottom: 16 }}>
            <CandidatePicker nightId={id} existing={new Set(candidates.map((c) => c.ref))} onAdded={refresh} />
          </Card>
        </>
      )}
    </div>
  );
}
