import { useEffect, useState } from "react";
import { Form, Input, Select, Button, Card, Typography, Space } from "antd";
import { DEFAULT_SETTINGS, useSettings, type Settings } from "../lib/settings";
import { ExternalLink } from "../components/ExternalLink";

const { Text } = Typography;

const KEYS: { field: keyof Settings; label: string; help: string; url: string }[] = [
  { field: "tmdbKey", label: "Clé TMDB (films, séries, émissions)", help: "Gratuite, compte TMDB → Paramètres → API.", url: "https://www.themoviedb.org/settings/api" },
  { field: "rawgKey", label: "Clé RAWG (jeux vidéo)", help: "Gratuite, compte RAWG → API.", url: "https://rawg.io/apidocs" },
  { field: "footballKey", label: "Clé football-data.org (foot)", help: "Gratuite, reçue par e-mail après inscription.", url: "https://www.football-data.org/client/register" },
];

const REGIONS = [
  { code: "FR", label: "France" },
  { code: "BE", label: "Belgique" },
  { code: "CH", label: "Suisse" },
  { code: "CA", label: "Canada" },
];

export function SettingsPage() {
  const { settings, save } = useSettings();
  const [form] = Form.useForm();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings) form.setFieldsValue(settings);
  }, [settings, form]);

  const onFinish = async (values: Settings) => {
    await save(values);
    setSaved(true);
  };

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <h1>Réglages</h1>
      <Text type="secondary" style={{ display: "block", marginBottom: 24 }}>
        Les clés restent sur cet appareil. AniList (animes, mangas) ne demande pas de clé.
      </Text>
      <Card>
        <Form form={form} onFinish={onFinish} layout="vertical">
          {KEYS.map((k) => (
            <Form.Item key={k.field} label={k.label} name={k.field} rules={[{ required: false }]}>
              <Input.Password
                autoComplete="off"
                spellCheck={false}
                toggleVisibility
              />
              <Text type="secondary" style={{ fontSize: "0.85rem", display: "block", marginTop: 4 }}>
                {k.help}{" "}
                <ExternalLink href={k.url}>Obtenir une clé</ExternalLink>
              </Text>
            </Form.Item>
          ))}
          <Form.Item name="region" label="Pays pour « Où regarder »">
            <Select
              options={REGIONS.map((r) => ({ label: r.label, value: r.code }))}
              style={{ width: "100%" }}
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">Enregistrer</Button>
              {saved && <Text type="secondary">Enregistré.</Text>}
            </Space>
          </Form.Item>
        </Form>
      </Card>
      <Text type="secondary" style={{ display: "block", marginTop: 16 }}>
        Données fournies par TMDB. Disponibilités : JustWatch. Animes et mangas : AniList. Jeux : RAWG.
        Football : football-data.org. Movyx n'est ni approuvé ni certifié par ces services.
      </Text>
    </div>
  );
}
