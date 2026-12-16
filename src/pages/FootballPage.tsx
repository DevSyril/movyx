import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Select, List, Button, Space, Typography, Divider, Alert, Spin } from "antd";

const { Title } = Typography;
import { useSettings } from "../lib/settings";
import { COMPETITIONS, isFinished, listTeams, teamMatches, type Team } from "../football/footballData";
import { follow, listFollowed, unfollow } from "../football/repo";
import { MatchRow } from "../football/MatchList";
import { errorKind, type FetchErrorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { Icon } from "../components/Icon";

const { Text } = Typography;

function TeamBlock({ team, apiKey, onRemove }: { team: Team; apiKey: string; onRemove: () => void }) {
  const { data = [], error, refetch, isLoading } = useQuery({
    queryKey: ["matches", team.id, apiKey],
    queryFn: () => teamMatches(team.id, apiKey),
  });
  const upcoming = data.filter((m) => !isFinished(m)).slice(0, 5);
  const results = data.filter(isFinished).reverse().slice(0, 5);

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
      {error ? (
        errorKind(error) === "invalid-key" ? (
          <KeyMissing source="football" invalid />
        ) : (
          <SourceError kind={errorKind(error) as FetchErrorKind} onRetry={() => refetch()} />
        )
      ) : isLoading ? (
        <Spin tip="Chargement…" />
      ) : (
        <>
          <Title level={5} style={{ marginBottom: 8 }}>Prochains matchs</Title>
          <List
            dataSource={upcoming}
            renderItem={(match) => (
              <List.Item>
                <MatchRow m={match} />
              </List.Item>
            )}
          >
            {upcoming.length === 0 && <Text type="secondary">Aucun match dans les 30 prochains jours.</Text>}
          </List>
          <Divider />
          <Title level={5} style={{ marginBottom: 8 }}>Derniers résultats</Title>
          <List
            dataSource={results}
            renderItem={(match) => (
              <List.Item>
                <MatchRow m={match} />
              </List.Item>
            )}
          >
            {results.length === 0 && <Text type="secondary">Aucun résultat récent.</Text>}
          </List>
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
      {isFetching && <Spin tip="Chargement…" />}
      <List
        grid={{ xs: 1, sm: 2, md: 3, lg: 4 }}
        dataSource={data.filter((t) => !followed.has(t.id))}
        renderItem={(team) => (
          <List.Item
            actions={[
              <Button type="text" icon={<Icon name="plus" />} onClick={() => onFollow(team)}>Suivre</Button>,
            ]}
          >
            <List.Item.Meta
              avatar={team.crest ? <img src={team.crest} alt="" /> : null}
              title={team.name}
            />
          </List.Item>
        )}
      >
        {data.filter((t) => !followed.has(t.id)).length === 0 && <Text type="secondary">Aucune équipe disponible.</Text>}
      </List>
    </Card>
  );
}

export function FootballPage() {
  const { settings } = useSettings();
  const qc = useQueryClient();
  const { data: teams = [] } = useQuery({ queryKey: ["followed"], queryFn: listFollowed });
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
      {teams.length === 0 && <Text type="secondary">Tu ne suis encore aucune équipe.</Text>}
      {key && teams.map((t) => <TeamBlock key={t.id} team={t} apiKey={key} onRemove={async () => { await unfollow(t.id); await refresh(); }} />)}
      {key && <TeamPicker apiKey={key} followed={new Set(teams.map((t) => t.id))} onFollow={async (t) => { await follow(t); await refresh(); }} />}
      <Text type="secondary" style={{ display: "block", marginTop: 16 }}>Données : football-data.org. Diffusion : consulte le diffuseur officiel.</Text>
    </div>
  );
}
