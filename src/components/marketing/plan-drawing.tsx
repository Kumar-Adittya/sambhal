/**
 * A quiet line drawing of a 2BHK floor plan, used behind the hero.
 * Decorative only (aria-hidden); strokes use the warm plan tone.
 */
export function PlanDrawing({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 640 420"
      fill="none"
      stroke="var(--mk-plan)"
      strokeWidth="1.25"
      className={className}
    >
      {/* outer walls */}
      <path d="M20 20h600v380H20z" strokeWidth="2.5" />
      {/* living / dining */}
      <path d="M20 230h250M270 20v120M270 180v220" strokeWidth="2" />
      {/* bedrooms */}
      <path d="M430 20v170M430 230v170M430 230h190M270 230h40M350 230h80" strokeWidth="2" />
      {/* kitchen + bath */}
      <path d="M520 190h100M520 140v50" strokeWidth="2" />
      {/* door swings */}
      <path d="M270 140a40 40 0 0 1 40 40" />
      <path d="M270 140v40" strokeDasharray="3 4" />
      <path d="M310 230a40 40 0 0 0 40-40" />
      <path d="M430 190a40 40 0 0 1 -40 40" />
      <path d="M520 140a30 30 0 0 0 -30 30" />
      {/* balcony */}
      <path d="M60 400v14h170v-14" />
      {/* window marks */}
      <path d="M80 20h90M480 20h90M620 280v70M20 90v80" strokeWidth="4" stroke="#fff" />
      <path d="M80 20h90M480 20h90M620 280v70M20 90v80" />
      <g fontFamily="var(--mk-sans)" fontSize="11" fill="var(--mk-plan)" stroke="none" letterSpacing="0.06em">
        <text x="40" y="52">LIVING  14&apos;6&quot; × 12&apos;</text>
        <text x="40" y="262">DINING</text>
        <text x="290" y="52">BED 2</text>
        <text x="450" y="52">MASTER BED</text>
        <text x="450" y="262">BED 3</text>
        <text x="530" y="172">BATH</text>
        <text x="290" y="262">PASSAGE</text>
        <text x="72" y="396">BALCONY</text>
      </g>
    </svg>
  );
}
