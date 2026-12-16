import dayjs from "dayjs";
import { Link, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Input, DatePicker, Button, Card, List, Typography } from "antd";
import { createNight, listNights } from "../nights/repo";
import { formatNightDate } from "../nights/format";
import type { Night } from "../nights/types";

const { Text } = Typography;
const DATETIME_PICKER = "datetime" as const;

function NightList({ nights }: { nights: Night[] }) {
  return (
    <List
      dataSource={nights}
      renderItem={(night) => (
        <List.Item
          actions={[
            <Link key="view" to={`/nights/${night.id}`}>Voir</Link>,
          ]}
        >
          <List.Item.Meta
            title={<strong>{night.title}</strong>}
            description={<Text type="secondary" style={{ textTransform: "capitalize" }}>{formatNightDate(night.startsAt)}</Text>}
          />
        </List.Item>
      )}
    />
  );
}

export function NightsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["nights"], queryFn: listNights });
  const [form] = Form.useForm();
  const now = Date.now();
  const upcoming = data.filter((n) => new Date(n.startsAt).getTime() >= now - 4 * 3600_000);
  const past = data.filter((n) => !upcoming.includes(n)).reverse();

  const onFinish = async (values: { title: string; when: dayjs.Dayjs }) => {
    const id = await createNight({ title: values.title.trim(), startsAt: values.when.toISOString(), notes: "" });
    await qc.invalidateQueries({ queryKey: ["nights"] });
    navigate(`/nights/${id}`);
  };

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <h1>Soirées ciné</h1>
      <Card title="Nouvelle soirée" style={{ marginBottom: 24 }}>
        <Form form={form} onFinish={onFinish} layout="vertical">
          <Form.Item name="title" label="Nom de la soirée" rules={[{ required: true, message: "Nom requis" }]}>
            <Input placeholder="Nom de la soirée (ex. Nuit SF chez Léa)" />
          </Form.Item>
          <Form.Item name="when" label="Date et heure" rules={[{ required: true, message: "Date requise" }]}>
            <DatePicker picker={DATETIME_PICKER as any} showTime={{ format: "HH:mm" }} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" disabled={!form.getFieldValue("title") || !form.getFieldValue("when")}>
              Créer
            </Button>
          </Form.Item>
        </Form>
      </Card>
      <Card title="À venir" style={{ marginBottom: 16 }}>
        {upcoming.length ? (
          <NightList nights={upcoming} />
        ) : (
          <Text type="secondary">Aucune soirée prévue.</Text>
        )}
      </Card>
      {past.length > 0 && (
        <Card title="Passées">
          <NightList nights={past} />
        </Card>
      )}
    </div>
  );
}
