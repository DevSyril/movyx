import { Select } from "antd";
import { QUALITY_OPTIONS, useDownloadQuality, type DownloadQuality } from "../lib/downloadQuality";

/** Picks the download quality; the choice is shared by every download button. */
export default function DownloadQualitySelect({ className, disabled }: { className?: string; disabled?: boolean }) {
  const [quality, setQuality] = useDownloadQuality();
  return (
    <Select<DownloadQuality>
      aria-label="Qualité de téléchargement"
      className={className}
      value={quality}
      onChange={setQuality}
      disabled={disabled}
      popupMatchSelectWidth={false}
      getPopupContainer={(el) => el.parentElement ?? document.body}
      options={QUALITY_OPTIONS.map((o) => ({ value: o.value, label: o.label, hint: o.hint }))}
      optionRender={(o) => (
        <span className="quality-option">
          {o.label} <span className="quality-option__hint">{(o.data as { hint: string }).hint}</span>
        </span>
      )}
    />
  );
}
