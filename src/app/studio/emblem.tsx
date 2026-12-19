/** The Studio emblem: an arched tower. Mount EmblemSymbol once, then use Emblem anywhere. */
export function EmblemSymbol() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="st-emblem" viewBox="0 0 44 58">
        <g fill="none" stroke="currentColor" strokeWidth="1.1">
          <path d="M3 56V22a19 19 0 0 1 38 0v34z" />
          <path d="M7 52V23a15 15 0 0 1 30 0v29z" />
          <path d="M14 52V27h7v25M23 52V20h7v32" />
          <path d="M15 31h5M15 35h5M15 39h5M15 43h5M24 24h5M24 28h5M24 32h5M24 36h5M24 40h5" />
          <path d="M7 46h30" opacity=".6" />
          <circle cx="31" cy="15" r="3" />
        </g>
      </symbol>
    </svg>
  );
}

export function Emblem({ className }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true">
      <use href="#st-emblem" />
    </svg>
  );
}
