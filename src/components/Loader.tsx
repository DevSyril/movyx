/**
 * Page loader: a film reel turning while its strip runs off, sprockets marching.
 * Announced to screen readers; still under prefers-reduced-motion.
 */
export function Loader({ label = "Chargement…", compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div className={`loader${compact ? " loader--compact" : ""}`} role="status" aria-live="polite">
      <svg className="loader__art" viewBox="0 0 120 80" aria-hidden="true">
        <g className="loader__reel">
          <circle cx="40" cy="40" r="30" className="loader__rim" />
          <circle cx="40" cy="40" r="5" className="loader__hub" />
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx="40" cy="22" r="7" className="loader__hole" transform={`rotate(${a} 40 40)`} />
          ))}
        </g>
        {/* the strip leaves the reel's bottom and runs right */}
        <path d="M40 70 H118" className="loader__strip" />
        <path d="M40 66.5 H118 M40 73.5 H118" className="loader__sprockets" />
      </svg>
      <span className="loader__label">{label}</span>
    </div>
  );
}
