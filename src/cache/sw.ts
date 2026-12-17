import { Workbox } from "workbox-window";

export function registerSW(): void {
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    const wb = new Workbox("/sw.js");
    wb.register().catch((error) => {
      console.error("Service Worker registration failed:", error);
    });
  }
}