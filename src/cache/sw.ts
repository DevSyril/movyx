import { Workbox } from "workbox-window";

export function registerSW(): void {
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    const wb = new Workbox("/sw.js");

    wb.addEventListener("waiting", () => {
      if (confirm("A new version of the app is available. Reload to update?")) {
        wb.addEventListener("controlling", () => {
          window.location.reload();
        });
        wb.messageSkipWaiting();
      }
    });

    wb.addEventListener("controlling", () => {
      window.location.reload();
    });

    wb.addEventListener("installed", (event) => {
      if (!event.isUpdate) {
        console.log("Service Worker installed for offline support");
      }
    });

    wb.register().catch((error) => {
      console.error("Service Worker registration failed:", error);
    });
  }
}
