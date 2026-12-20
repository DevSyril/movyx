import { Button, message } from "antd";
import { setDownloadFolder, useDownloadFolder } from "../lib/downloadFolder";
import { Icon } from "./Icon";

/** Sets the folder downloads are saved in, so it is not asked each time. */
export function DownloadFolder() {
  const folder = useDownloadFolder();

  const choose = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const chosen = await open({ directory: true, title: "Dossier des téléchargements", defaultPath: folder ?? undefined });
      if (typeof chosen === "string") setDownloadFolder(chosen);
    } catch (err) {
      message.error(`Impossible de choisir un dossier : ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <section className="dl-folder" aria-label="Dossier des téléchargements">
      <Icon name="folder" size={20} />
      <div className="dl-folder__text">
        <span className="dl-folder__label">Dossier des téléchargements</span>
        <span className="dl-folder__path">{folder ?? "Demandé à chaque téléchargement"}</span>
      </div>
      <Button size="small" onClick={choose}>
        {folder ? "Changer" : "Choisir un dossier"}
      </Button>
      {folder && (
        <Button size="small" type="text" onClick={() => setDownloadFolder(null)}>
          Toujours demander
        </Button>
      )}
    </section>
  );
}
