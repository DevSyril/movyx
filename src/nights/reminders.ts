import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { load } from "@tauri-apps/plugin-store";
import { listNights } from "./repo";
import type { Night } from "./types";

const WINDOW_MS = 60 * 60_000;

export function dueReminders(nights: Night[], now: Date, notified: Set<number>): Night[] {
  const t = now.getTime();
  return nights.filter((n) => {
    const start = new Date(n.startsAt).getTime();
    return !notified.has(n.id) && start >= t && start - t <= WINDOW_MS;
  });
}

async function check(): Promise<void> {
  const store = await load("settings.json", { autoSave: false, defaults: {} });
  const notified = new Set((await store.get<number[]>("notifiedNights")) ?? []);
  const due = dueReminders(await listNights(), new Date(), notified);
  if (due.length === 0) return;
  let granted = await isPermissionGranted();
  if (!granted) granted = (await requestPermission()) === "granted";
  if (!granted) return;
  for (const n of due) {
    const time = new Date(n.startsAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    sendNotification({ title: "Movyx", body: `Soirée ciné : ${n.title} à ${time}` });
    notified.add(n.id);
  }
  await store.set("notifiedNights", [...notified]);
  await store.save();
}

export function startReminderLoop(): () => void {
  const run = () => void check().catch((e) => console.warn("reminders:", e));
  run();
  const timer = setInterval(run, 60_000);
  return () => clearInterval(timer);
}
