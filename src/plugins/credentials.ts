import { load } from "@tauri-apps/plugin-store";

const CREDENTIALS_FILE = "credentials.json";
const CREDENTIALS_KEY = "plugin_credentials";

const ENCRYPTION_KEY_NAME = "movyx_credentials_key";

async function getEncryptionKey(): Promise<CryptoKey> {
  const subtle = crypto.subtle;
  const stored = localStorage.getItem(ENCRYPTION_KEY_NAME);
  
  if (stored) {
    const keyData = Uint8Array.from(atob(stored), c => c.charCodeAt(0));
    return subtle.importKey("raw", keyData, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  }
  
  const key = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const exported = await subtle.exportKey("raw", key);
  localStorage.setItem(ENCRYPTION_KEY_NAME, btoa(String.fromCharCode(...new Uint8Array(exported))));
  return key;
}

async function encrypt(plaintext: string): Promise<string> {
  const key = await getEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(ciphertext), iv.length);
  return btoa(String.fromCharCode(...combined));
}

async function decrypt(ciphertextB64: string): Promise<string> {
  const key = await getEncryptionKey();
  const combined = Uint8Array.from(atob(ciphertextB64), c => c.charCodeAt(0));
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return new TextDecoder().decode(decrypted);
}

async function credentialsStore() {
  return load(CREDENTIALS_FILE, { autoSave: false, defaults: {} });
}

export async function savePluginCredentials(pluginId: string, credentials: Record<string, string>): Promise<void> {
  const store = await credentialsStore();
  const allCredentials = (await store.get<Record<string, string>>(CREDENTIALS_KEY)) ?? {};
  const encrypted = await encrypt(JSON.stringify(credentials));
  allCredentials[pluginId] = encrypted;
  await store.set(CREDENTIALS_KEY, allCredentials);
  await store.save();
}

export async function loadPluginCredentials(pluginId: string): Promise<Record<string, string>> {
  const store = await credentialsStore();
  const allCredentials = (await store.get<Record<string, string>>(CREDENTIALS_KEY)) ?? {};
  const encrypted = allCredentials[pluginId];
  if (!encrypted) return {};
  try {
    const decrypted = await decrypt(encrypted);
    return JSON.parse(decrypted);
  } catch {
    return {};
  }
}

export async function deletePluginCredentials(pluginId: string): Promise<void> {
  const store = await credentialsStore();
  const allCredentials = (await store.get<Record<string, string>>(CREDENTIALS_KEY)) ?? {};
  delete allCredentials[pluginId];
  await store.set(CREDENTIALS_KEY, allCredentials);
  await store.save();
}