import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, Button, Tag, Typography, Space, Divider, Row, Col, Tabs } from "antd";
import { useSettings } from "../lib/settings";
import { detailsTmdb } from "../media/tmdb";
import { detailsAnilist } from "../media/anilist";
import { detailsRawg } from "../media/rawg";
import { KIND_LABEL, type MediaDetails, type MediaKind, type Provider, type Source } from "../media/types";
import { errorKind } from "../lib/http";
import { KeyMissing, SourceError } from "../components/KeyMissing";
import { ExternalLink, openExternal } from "../components/ExternalLink";
import { Icon } from "../components/Icon";
import { WatchlistButton } from "../components/WatchlistButton";
import { watchTotal } from "../watchlist/progress";
import { StreamSources } from "../components/StreamSources";
import { getPluginsForKind } from "../plugins/registry";
import type { StreamSource } from "../plugins/types";

const { Text } = Typography;

const GROUPS: { label: string; types: Provider["type"][] }[] = [
  { label: "Abonnement", types: ["flatrate"] },
  { label: "Gratuit", types: ["free", "ads"] },
  { label: "Location", types: ["rent"] },
  { label: "Achat", types: ["buy"] },
];

function keyFor(source: Source, s: { tmdbKey: string; rawgKey: string }) {
  if (source === "tmdb") return s.tmdbKey;
  if (source === "rawg") return s.rawgKey;
  return "none-needed";
}

function WhereToWatch({ d }: { d: MediaDetails }) {
  if (d.providers.length === 0) {
    return (
      <Text type="secondary">
        {d.kind === "game"
          ? "Aucune boutique référencée pour ce jeu."
          : "Pas disponible en streaming en France pour le moment."}
      </Text>
    );
  }
  return (
    <Space direction="vertical" style={{ width: "100%" }}>
      {GROUPS.map((g) => {
        const list = d.providers.filter((p) => g.types.includes(p.type));
        if (list.length === 0) return null;
        return (
          <div key={g.label}>
            <Text type="secondary" style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
              {g.label}
            </Text>
            <Space wrap>
              {list.map((p) => {
                const href = p.url ?? d.providersLink;
                const content = (
                  <>
                    {p.logo && <img src={p.logo} alt="" width={28} height={28} style={{ borderRadius: 6 }} />}
                    {p.name}
                  </>
                );
                return href ? (
                  <ExternalLink key={p.name} href={href}>
                    <Button type="text">{content}</Button>
                  </ExternalLink>
                ) : (
                  <Button type="text" disabled>{content}</Button>
                );
              })}
            </Space>
          </div>
        );
      })}
      {d.providersLink && (
        <ExternalLink href={d.providersLink}>
          <Text type="secondary">Voir toutes les offres</Text>
        </ExternalLink>
      )}
    </Space>
  );
}

export function TitlePage() {
  const params = useParams();
  const source = params.source as Source;
  const kind = params.kind as MediaKind;
  const id = params.id ?? "";
  const { settings } = useSettings();
  const key = settings ? keyFor(source, settings) : "";

  const { data: d, error, isLoading, refetch } = useQuery({
    queryKey: ["details", source, kind, id, key, settings?.region],
    enabled: !!settings && !!key,
    queryFn: () => {
      if (source === "tmdb") return detailsTmdb(kind as "movie" | "tv", id, key, settings!.region);
      if (source === "anilist") return detailsAnilist(id);
      return detailsRawg(id, key);
    },
  });

  const plugins = getPluginsForKind(kind);
  const pluginIds = plugins.map((p) => p.id);

  const { data: streamsData, isLoading: streamsLoading, error: streamsError } = useQuery({
    queryKey: ["streams", kind, id, pluginIds],
    enabled: !!d && pluginIds.length > 0,
    queryFn: async () => {
      const results: Record<string, StreamSource[]> = {};
      for (const plugin of plugins) {
        try {
          const streams = await plugin.streams(id);
          if (streams.length > 0) {
            results[plugin.id] = streams;
          }
        } catch {
          // Ignore individual plugin errors
        }
      }
      return results;
    },
  });

  if (settings && !key) return <div style={{ padding: 24 }}><KeyMissing source={source} /></div>;
  if (error) {
    const k = errorKind(error);
    return (
      <div style={{ padding: 24 }}>
        {k === "invalid-key" ? <KeyMissing source={source} invalid /> : <SourceError kind={k} onRetry={() => refetch()} />}
      </div>
    );
  }
  if (isLoading || !d) return <div style={{ padding: 24 }}><Text type="secondary">Chargement…</Text></div>;

  const tabs = [
    {
      key: "details",
      label: "Détails",
      children: (
        <Space direction="vertical" style={{ width: "100%", alignItems: "flex-start", marginTop: 16 }}>
          <Tag color="gold">{KIND_LABEL[d.kind]}</Tag>
          <Typography.Title level={2}>{d.title} {d.year && <Text type="secondary" style={{ fontWeight: 400 }}>({d.year})</Text>}</Typography.Title>
          {d.genres.length > 0 && <Text type="secondary">{d.genres.join(" · ")}</Text>}
          {d.totalUnits != null && (
            <Text type="secondary">
              {d.totalUnits} {d.kind === "manga" ? "chapitres" : "épisodes"}
              {d.ongoing && " (en cours)"}
            </Text>
          )}
          <Space>
            <WatchlistButton item={d} total={watchTotal(d)} />
            {d.trailerUrl && (
              <Button onClick={() => openExternal(d.trailerUrl!)}><Icon name="play" /> Bande-annonce</Button>
            )}
          </Space>
          {d.overview && <Text style={{ maxWidth: 720 }}>{d.overview}</Text>}
        </Space>
      ),
    },
    {
      key: "where",
      label: d.kind === "game" ? "Où l'acheter" : "Où regarder",
      children: (
        <Space direction="vertical" style={{ width: "100%", alignItems: "flex-start", marginTop: 16 }}>
          <WhereToWatch d={d} />
          {d.externalLinks.length > 0 && (
            <>
              <Divider />
              <Space wrap>
                {d.externalLinks.map((l) => (
                  <ExternalLink key={l.url} href={l.url}>
                    <Button type="text"><Icon name="external" /> {l.label}</Button>
                  </ExternalLink>
                ))}
              </Space>
            </>
          )}
          {source === "tmdb" && (
            <Text type="secondary" style={{ marginTop: 16 }}>Données fournies par TMDB. Disponibilités : JustWatch.</Text>
          )}
        </Space>
      ),
    },
          {
            key: "sources",
            label: "Sources",
            children: (
              <StreamSources
                streams={streamsData}
                mediaId={id}
                mediaTitle={d.title}
                mediaKind={d.kind}
                source={undefined}
                isLoading={streamsLoading}
                error={streamsError as Error | null}
                plugins={plugins.map((p) => ({ id: p.id, name: p.name, baseUrl: p.baseUrl }))}
              />
            ),
          },
  ];

  return (
    <div style={{ maxWidth: 1000, margin: "0 auto" }}>
      <Card>
        <Row gutter={[24, 16]}>
          <Col xs={24} sm={24} md={8} lg={6}>
            <Card style={{ textAlign: "center" }}>
              {d.poster ? (
                <img src={d.poster} alt="" style={{ width: "100%", borderRadius: 8 }} />
              ) : (
                <div style={{ height: 300, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-raised)", borderRadius: 8 }}>
                  <Text type="secondary">{KIND_LABEL[d.kind]}</Text>
                </div>
              )}
            </Card>
          </Col>
          <Col xs={24} sm={24} md={16} lg={18}>
            <Tabs
              items={tabs}
              defaultActiveKey="details"
            />
          </Col>
        </Row>
      </Card>
    </div>
  );
}
