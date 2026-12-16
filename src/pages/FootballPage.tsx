import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Select, Table, Button, Space, Typography, Divider, Empty, Skeleton } from "antd";
import type { ColumnType } from "antd/es/table";
type TableColumn<T> = ColumnType<T>;

const { Title, Text } = Typography;
import { useSettings } from "../lib/settings";
import { COMPETITIONS, isFinished, listTeams, teamMatches, type Team, type Match } from "../football/footballData";
import { follow, listFollowed, unfollow } from "../football/repo";
import { errorKind, type FetchErrorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { Icon } from "../components/Icon";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const matchColumns: TableColumn<Match>[] = [
  {
    title: "Date",
    key: "utcDate",
    dataIndex: "utcDate",
    sorter: (a: Match, b: Match) => a.utcDate.localeCompare(b.utcDate),
    render: (_: unknown, m: Match) => <Text type="secondary">{fmt(m.utcDate)}</Text>,
  },
  {
    title: "Domicile",
    key: "home",
    dataIndex: "home",
    sorter: (a: Match, b: Match) => a.home.name.localeCompare(b.home.name),
    render: (_: unknown, m: Match) => (
      <Space>
        <Text strong>{m.home.name}</Text>
        {m.home.crest && <img src={m.home.crest} alt="" width={20} height={20} />}
      </Space>
    ),
  },
  {
    title: "Score",
    key: "score",
    dataIndex: "score",
    render: (_: unknown, m: Match) => <Text strong>{isFinished(m) ? `${m.score.home ?? "-"} – ${m.score.away ?? "-"}` : "vs"}</Text>,
  },
  {
    title: "Extérieur",
    key: "away",
    dataIndex: "away",
    sorter: (a: Match, b: Match) => a.away.name.localeCompare(b.away.name),
    render: (_: unknown, m: Match) => (
      <Space>
        {m.away.crest && <img src={m.away.crest} alt="" width={20} height={20} />}
        <Text strong>{m.away.name}</Text>
      </Space>
    ),
  },
  {
    title: "Compétition",
    key: "competition",
    dataIndex: "competition",
    sorter: (a: Match, b: Match) => a.competition.localeCompare(b.competition),
    render: (_: unknown, m: Match) => <Text type="secondary">{m.competition}</Text>,
  },
];

function TeamBlock({ team, apiKey, onRemove }: { team: Team; apiKey: string; onRemove: () => void }) {
  const { data = [], error, refetch, isLoading } = useQuery({
    queryKey: ["matches", team.id, apiKey],
    queryFn: () => teamMatches(team.id, apiKey),
  });
  const upcoming = data.filter((m) => !isFinished(m));
  const results = data.filter(isFinished).reverse();

  const renderEmpty = (description: string) => (
    <Empty description={description} image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: "16px 0" }} />
  );

  if (error) {
    return (
      <Card
        title={
          <Space>
            {team.crest && <img src={team.crest} alt="" width={28} height={28} />}
            <Text strong>{team.name}</Text>
            <Button type="text" danger icon={<Icon name="trash" />} aria-label={`Ne plus suivre ${team.name}`} onClick={onRemove} />
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        {errorKind(error) === "invalid-key" ? <KeyMissing source="football" invalid /> : <SourceError kind={errorKind(error) as FetchErrorKind} onRetry={() => refetch()} />}
      </Card>
    );
  }

  return (
    <Card
      title={
        <Space>
          {team.crest && <img src={team.crest} alt="" width={28} height={28} />}
          <Text strong>{team.name}</Text>
          <Button type="text" danger icon={<Icon name="trash" />} aria-label={`Ne plus suivre ${team.name}`} onClick={onRemove} />
        </Space>
      }
      style={{ marginBottom: 16 }}
    >
      {isLoading ? (
        <>
          <Title level={5} style={{ marginBottom: 8 }}>Prochains matchs</Title>
          <Skeleton active avatar={false} paragraph={{ rows: 5 }} />
          <Divider />
          <Title level={5} style={{ marginBottom: 8 }}>Derniers résultats</Title>
          <Skeleton active avatar={false} paragraph={{ rows: 5 }} />
        </>
      ) : (
        <>
          <Title level={5} style={{ marginBottom: 8 }}>Prochains matchs</Title>
          {upcoming.length === 0 ? (
            renderEmpty("Aucun match dans les 30 prochains jours.")
          ) : (
            <Table
              columns={matchColumns}
              dataSource={upcoming}
              rowKey="id"
              pagination={{ pageSize: 5, showSizeChanger: false }}
            />
          )}
          <Divider />
          <Title level={5} style={{ marginBottom: 8 }}>Derniers résultats</Title>
          {results.length === 0 ? (
            renderEmpty("Aucun résultat récent.")
          ) : (
            <Table
              columns={matchColumns}
              dataSource={results}
              rowKey="id"
              pagination={{ pageSize: 5, showSizeChanger: false }}
            />
          )}
        </>
      )}
    </Card>
  );
}

function TeamPicker({ apiKey, followed, onFollow }: { apiKey: string; followed: Set<number>; onFollow: (t: Team) => void }) {
  const [code, setCode] = useState("");
  const { data = [], error, isFetching } = useQuery({
    queryKey: ["teams", code, apiKey],
    enabled: !!code,
    queryFn: () => listTeams(code, apiKey),
    staleTime: 24 * 3600_000,
  });

  const availableTeams = data.filter((t) => !followed.has(t.id));

  return (
    <Card title="Suivre une équipe" style={{ marginBottom: 16 }}>
      <Select
        value={code}
        onChange={(value) => setCode(value)}
        placeholder="Choisir une compétition…"
        options={COMPETITIONS.map((c) => ({ label: c.label, value: c.code }))}
        style={{ width: "100%", marginBottom: 16 }}
        aria-label="Compétition"
      />
      {error && (errorKind(error) === "invalid-key" ? <KeyMissing source="football" invalid /> : <SourceError kind={errorKind(error) as FetchErrorKind} />)}
      {isFetching ? (
        <Skeleton active avatar={true} paragraph={{ rows: 4 }} />
      ) : availableTeams.length === 0 ? (
        <Empty description="Aucune équipe disponible." image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: "16px 0" }} />
      ) : (
        <Table
          columns={[
            {
              title: "Équipe",
              key: "name",
              dataIndex: "name",
              sorter: (a: Team, b: Team) => a.name.localeCompare(b.name),
              render: (_, team: Team) => (
                <Space>
                  {team.crest && <img src={team.crest} alt="" width={28} height={28} />}
                  <Text strong>{team.name}</Text>
                </Space>
              ),
            },
            {
              title: "Action",
              key: "action",
              dataIndex: "action",
              render: (_: unknown, team: Team) => (
                <Button type="text" icon={<Icon name="plus" />} onClick={() => onFollow(team)}>Suivre</Button>
              ),
            },
          ]}
          dataSource={availableTeams}
          rowKey="id"
          pagination={{ pageSize: 10, showSizeChanger: true }}
        />
      )}
    </Card>
  );
}

export function FootballPage() {
  const { settings } = useSettings();
  const qc = useQueryClient();
  const { data: teams = [], isLoading: teamsLoading } = useQuery({ queryKey: ["followed"], queryFn: listFollowed });
  const refresh = () => qc.invalidateQueries({ queryKey: ["followed"] });

  if (settings && !settings.footballKey) {
    return (
      <div style={{ maxWidth: 860, margin: "0 auto", padding: 24 }}>
        <h1>Foot</h1>
        <KeyMissing source="football" />
      </div>
    );
  }
  const key = settings?.footballKey ?? "";

  return (
    <div style={{ maxWidth: 860, margin: "0 auto" }}>
      <h1>Foot</h1>
      {teamsLoading ? (
        <Skeleton active avatar={false} paragraph={{ rows: 3 }} />
      ) : teams.length === 0 ? (
        <Empty description="Tu ne suis encore aucune équipe." image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <>
          {key && teams.map((t) => <TeamBlock key={t.id} team={t} apiKey={key} onRemove={async () => { await unfollow(t.id); await refresh(); }} />)}
          {key && <TeamPicker apiKey={key} followed={new Set(teams.map((t) => t.id))} onFollow={async (t) => { await follow(t); await refresh(); }} />}
        </>
      )}
      <Text type="secondary" style={{ display: "block", marginTop: 16 }}>Données : football-data.org. Diffusion : consulte le diffuseur officiel.</Text>
    </div>
  );
}
