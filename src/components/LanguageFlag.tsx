import { Fragment } from "react";
import { Icon } from "./Icon";
import type { StreamLanguage } from "../plugins/types";

const NAME: Record<StreamLanguage, string> = {
  fr: "Français",
  "fr-CA": "Français (Québec)",
  vostfr: "Version originale sous-titrée en français",
  original: "Version originale",
  ja: "Japonais",
};
export const languageName = (l?: StreamLanguage) => (l ? NAME[l] : "Langue non précisée");

const FRANCE = (
  <>
    <path fill="#fff" d="M0 0h18v12H0z" />
    <path fill="#0055a4" d="M0 0h6v12H0z" />
    <path fill="#ef4135" d="M12 0h6v12h-6z" />
  </>
);

const UK = (
  <>
    <path fill="#012169" d="M0 0h18v12H0z" />
    <path stroke="#fff" strokeWidth="2.4" d="M0 0l18 12M18 0L0 12" />
    <path stroke="#c8102e" strokeWidth="1" d="M0 0l18 12M18 0L0 12" />
    <path stroke="#fff" strokeWidth="4" d="M9 0v12M0 6h18" />
    <path stroke="#c8102e" strokeWidth="2.2" d="M9 0v12M0 6h18" />
  </>
);

/** Drawn rather than emoji: Windows has no flag emoji. Quebec's lilies are simplified. */
const FLAG: Record<StreamLanguage, React.ReactNode[]> = {
  fr: [FRANCE],
  original: [UK],
  // Audio, then subtitles.
  vostfr: [UK, FRANCE],
  "fr-CA": [
    <Fragment key="flag">
      <path fill="#003da5" d="M0 0h18v12H0z" />
      <path fill="#fff" d="M7.8 0h2.4v12H7.8zM0 4.8h18v2.4H0z" />
      <path fill="#fff" d="M3.9.8 5 2.4 3.9 4 2.8 2.4zM14.1.8l1.1 1.6L14.1 4 13 2.4zM3.9 8 5 9.6l-1.1 1.6-1.1-1.6zM14.1 8l1.1 1.6-1.1 1.6L13 9.6z" />
    </Fragment>,
  ],
  ja: [
    <Fragment key="flag">
      <path fill="#fff" d="M0 0h18v12H0z" />
      <circle cx="9" cy="6" r="3.4" fill="#bc002d" />
    </Fragment>,
  ],
};

/** Language of a stream, as a flag; a globe when the source does not tell it. */
export function LanguageFlag({ language }: { language?: StreamLanguage }) {
  return (
    <span className="language-flag" role="img" aria-label={languageName(language)}>
      {language ? (
        FLAG[language].map((flag, i) => (
          <svg key={i} width="18" height="12" viewBox="0 0 18 12" aria-hidden="true">
            {flag}
          </svg>
        ))
      ) : (
        <Icon name="globe" size={14} />
      )}
    </span>
  );
}
