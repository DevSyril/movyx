import { useSyncExternalStore } from "react";

const KEY = "movyx-download-folder";
const listeners = new Set<() => void>();

/** Folder where every download goes; null: ask each time. */
export function getDownloadFolder(): string | null {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null; // storage unavailable
  }
}

export function setDownloadFolder(folder: string | null) {
  try {
    if (folder) localStorage.setItem(KEY, folder);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: keeps asking */
  }
  listeners.forEach((l) => l());
}

export const useDownloadFolder = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getDownloadFolder,
    () => null,
  );
