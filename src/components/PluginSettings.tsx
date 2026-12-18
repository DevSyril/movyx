import { useState, useMemo, useEffect } from "react";
import { Collapse, Switch, Input, Form, Typography, Divider, Alert, Button, Space } from "antd";
import { useSettings, type PluginConfig } from "../lib/settings";
import { getAllPlugins } from "../plugins/registry";
import { loadPluginCredentials, savePluginCredentials } from "../plugins/credentials";

const { Text } = Typography;

interface CredentialField {
  key: string;
  label: string;
  type: "password" | "text";
  placeholder?: string;
}

const PLUGIN_CREDENTIAL_FIELDS: Record<string, CredentialField[]> = {
  movySx: [
    { key: "cookie", label: "Cookie", type: "password", placeholder: "Session cookie for movy.sx" },
  ],
  animeSama: [
    { key: "cookie", label: "Cookie", type: "password", placeholder: "Session cookie for anime-sama.tv" },
  ],
  frenchStream: [
    { key: "cookie", label: "Cookie", type: "password", placeholder: "Session cookie for french-stream.net" },
  ],
};

interface CollapseItem {
  key: string;
  label: string;
  children: React.ReactNode;
  extra?: React.ReactNode;
}

export function PluginSettings() {
  const { settings, save } = useSettings();
  const plugins = getAllPlugins();
  const [pluginConfigs, setPluginConfigs] = useState<Record<string, PluginConfig>>({});
  const [customHeaders, setCustomHeaders] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [headerErrors, setHeaderErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!settings) return;
    const initialConfigs: Record<string, PluginConfig> = { ...settings.plugins };
    const initialHeaders: Record<string, string> = {};
    
    for (const [pluginId, config] of Object.entries(settings.plugins)) {
      initialHeaders[pluginId] = config.customHeaders 
        ? JSON.stringify(config.customHeaders, null, 2) 
        : "{}";
    }
    
    setPluginConfigs(initialConfigs);
    setCustomHeaders(initialHeaders);

    const loadCredentials = async () => {
      for (const pluginId of Object.keys(settings.plugins)) {
        const credentials = await loadPluginCredentials(pluginId);
        if (Object.keys(credentials).length > 0) {
          setPluginConfigs((prev) => ({
            ...prev,
            [pluginId]: { ...prev[pluginId], credentials },
          }));
        }
      }
    };
    loadCredentials();
  }, [settings]);

  const handleEnabledChange = (pluginId: string, enabled: boolean) => {
    setPluginConfigs((prev) => ({
      ...prev,
      [pluginId]: { ...prev[pluginId], enabled },
    }));
  };

  const handleCredentialChange = (pluginId: string, key: string, value: string) => {
    setPluginConfigs((prev) => ({
      ...prev,
      [pluginId]: {
        ...prev[pluginId],
        credentials: { ...prev[pluginId]?.credentials, [key]: value },
      },
    }));
  };

  const handleCustomHeadersChange = (pluginId: string, value: string) => {
    setCustomHeaders((prev) => ({ ...prev, [pluginId]: value }));
    try {
      const parsed = value ? JSON.parse(value) : {};
      setHeaderErrors((prev) => ({ ...prev, [pluginId]: false }));
      setPluginConfigs((prev) => ({
        ...prev,
        [pluginId]: { ...prev[pluginId], customHeaders: parsed },
      }));
    } catch {
      setHeaderErrors((prev) => ({ ...prev, [pluginId]: true }));
    }
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      for (const [pluginId, config] of Object.entries(pluginConfigs)) {
        if (config.credentials && Object.keys(config.credentials).length > 0) {
          await savePluginCredentials(pluginId, config.credentials);
        }
      }
      const configsToSave: Record<string, PluginConfig> = {};
      for (const [pluginId, config] of Object.entries(pluginConfigs)) {
        const { credentials, ...rest } = config;
        configsToSave[pluginId] = rest;
      }
      await save({ ...settings, plugins: configsToSave });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const getInitialCustomHeaders = (pluginId: string): string => {
    const headers = pluginConfigs[pluginId]?.customHeaders;
    return headers ? JSON.stringify(headers, null, 2) : "{}";
  };

  const collapseItems = useMemo<CollapseItem[]>(() => {
    return plugins.map((plugin) => {
      const config = pluginConfigs[plugin.id] ?? { enabled: true, credentials: {}, customHeaders: {} };
      const credentialFields = PLUGIN_CREDENTIAL_FIELDS[plugin.id] ?? [];
      const initialCustomHeaders = getInitialCustomHeaders(plugin.id);

      return {
        key: plugin.id,
        label: plugin.name,
        extra: (
          <Switch
            checked={config.enabled}
            onChange={(checked) => handleEnabledChange(plugin.id, checked)}
            aria-label={`Activer ${plugin.name}`}
          />
        ),
        children: (
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
            <Divider orientation="left">Identifiants</Divider>
            {credentialFields.length > 0 ? (
              credentialFields.map((field) => (
                <Form.Item key={field.key} label={field.label} style={{ marginBottom: 0 }}>
                  <Input.Password
                    value={config.credentials?.[field.key] ?? ""}
                    onChange={(e) => handleCredentialChange(plugin.id, field.key, e.target.value)}
                    placeholder={field.placeholder}
                    autoComplete="off"
                    visibilityToggle
                  />
                </Form.Item>
              ))
            ) : (
              <Text type="secondary">Aucun identifiant requis pour ce plugin.</Text>
            )}

            <Divider orientation="left">En-têtes HTTP personnalisés (JSON)</Divider>
            <Form.Item
              style={{ marginBottom: 0 }}
              validateStatus={headerErrors[plugin.id] ? "error" : undefined}
              help={headerErrors[plugin.id] ? "JSON invalide" : undefined}
            >
              <Input.TextArea
                value={customHeaders[plugin.id] ?? initialCustomHeaders}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => handleCustomHeadersChange(plugin.id, e.target.value)}
                placeholder='{ "User-Agent": "Custom Agent", "X-Custom-Header": "value" }'
                rows={4}
                style={{ fontFamily: "monospace", fontSize: "0.85rem" }}
              />
              <Text type="secondary" style={{ fontSize: "0.8rem", display: "block", marginTop: 4 }}>
                Format JSON. Ces en-têtes seront ajoutés aux requêtes vers {plugin.baseUrl}.
              </Text>
            </Form.Item>

            <Divider orientation="left">Informations</Divider>
            <Text type="secondary" style={{ fontSize: "0.85rem" }}>
              <strong>ID :</strong> {plugin.id} | <strong>URL de base :</strong>{" "}
              <a href={plugin.baseUrl} target="_blank" rel="noopener noreferrer">{plugin.baseUrl}</a> |{" "}
              <strong>Types supportés :</strong> {plugin.supports.join(", ")}
            </Text>
          </div>
        ),
      };
    });
  }, [plugins, pluginConfigs, customHeaders]);

  return (
    <div style={{ maxWidth: 800, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <h1>Plugins</h1>
        <Space>
          {saved && <Text type="success">Enregistré</Text>}
          <Button type="primary" onClick={handleSave} loading={saving}>
            Enregistrer
          </Button>
        </Space>
      </div>

      <Alert
        message="Gestion des plugins de scraping"
        description="Activez/désactivez les sources et configurez les identifiants si nécessaire. Les identifiants sont stockés de manière chiffrée sur cet appareil."
        type="info"
        showIcon
        style={{ marginBottom: 24 }}
      />

      <Collapse items={collapseItems} accordion={false} bordered />

      {plugins.length === 0 && (
        <Alert message="Aucun plugin disponible" description="Aucun plugin de scraping n'est enregistré." type="warning" />
      )}
    </div>
  );
}