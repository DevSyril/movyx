import { Select } from "antd";
import { LANGUAGE_OPTIONS, type AudioLanguage } from "../lib/audioLanguage";

interface Props {
  value: AudioLanguage;
  onChange: (l: AudioLanguage) => void;
  className?: string;
}

/** Picks the audio language of the embedded player. */
export default function AudioLanguageSelect({ value, onChange, className }: Props) {
  return (
    <Select<AudioLanguage>
      aria-label="Langue audio"
      className={className}
      value={value}
      onChange={onChange}
      popupMatchSelectWidth={false}
      getPopupContainer={(el) => el.parentElement ?? document.body}
      options={LANGUAGE_OPTIONS.map(({ value, label }) => ({ value, label }))}
    />
  );
}
