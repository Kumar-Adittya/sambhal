/**
 * Glossy inline icons for the hero headline: a small isometric building
 * ("property") and two overlapping chat bubbles ("enquiry"). Decorative.
 * Motion lives in marketing.css under prefers-reduced-motion: no-preference.
 */

type Pt = [number, number];

// Isometric faces of the building box (tan 26.57deg = 0.5 slope).
const LEFT = { o: [14, 21] as Pt, u: [18, 9] as Pt, v: [0, 24] as Pt };
const RIGHT = { o: [32, 30] as Pt, u: [18, -9] as Pt, v: [0, 24] as Pt };

function quad(f: typeof LEFT, u0: number, u1: number, v0: number, v1: number) {
  const p = (u: number, v: number) => `${(f.o[0] + u * f.u[0] + v * f.v[0]).toFixed(2)},${(f.o[1] + u * f.u[1] + v * f.v[1]).toFixed(2)}`;
  return [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)].join(" ");
}

export function PropertyIcon() {
  return (
    <span className="mk-hero-icon mk-hero-icon-property" aria-hidden="true">
      <svg viewBox="0 0 64 64" focusable="false">
        <defs>
          <linearGradient id="mk-pi-top" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e4eafb" />
          </linearGradient>
          <linearGradient id="mk-pi-left" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f7f9ff" />
            <stop offset="1" stopColor="#d9e1f6" />
          </linearGradient>
          <linearGradient id="mk-pi-right" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e3e9fa" />
            <stop offset="1" stopColor="#c3cff0" />
          </linearGradient>
          <linearGradient id="mk-pi-glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6f97ff" />
            <stop offset="1" stopColor="#1f4fd1" />
          </linearGradient>
          <linearGradient id="mk-pi-pane" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#cfdcff" />
          </linearGradient>
          <radialGradient id="mk-pi-shadow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#1f4fd1" stopOpacity="0.28" />
            <stop offset="1" stopColor="#1f4fd1" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g transform="translate(32 38) scale(1.2) translate(-32 -38)">
        <ellipse cx="32" cy="55" rx="27" ry="8" fill="url(#mk-pi-shadow)" />

        {/* base plate */}
        <polygon points="5,46 32,59.5 59,46 59,49 32,62.5 5,49" fill="#cdd7f3" />
        <polygon points="32,32.5 59,46 32,59.5 5,46" fill="url(#mk-pi-top)" stroke="#d6def5" strokeWidth="0.6" />
        <polygon points="32,36 52,46 32,56 12,46" fill="none" stroke="#bccbf5" strokeWidth="0.7" />

        <g className="mk-pi-house">
          {/* box */}
          <polygon points={quad(LEFT, 0, 1, 0, 1)} fill="url(#mk-pi-left)" />
          <polygon points={quad(RIGHT, 0, 1, 0, 1)} fill="url(#mk-pi-right)" />
          <polygon points="14,21 32,12 50,21 32,30" fill="url(#mk-pi-top)" />
          {/* roof cap */}
          <polygon points="21,21 32,15.5 43,21 43,22.6 32,28.1 21,22.6" fill="#d3ddf7" />
          <polygon points="21,19.4 32,13.9 43,19.4 32,24.9" fill="#ffffff" stroke="#dfe6fa" strokeWidth="0.5" />
          {/* band between floors */}
          <polygon points={quad(LEFT, 0, 1, 0.5, 0.56)} fill="#ffffff" opacity="0.9" />
          <polygon points={quad(RIGHT, 0, 1, 0.5, 0.56)} fill="#e9eefc" opacity="0.9" />

          {/* upper windows */}
          <polygon points={quad(LEFT, 0.12, 0.88, 0.14, 0.42)} fill="url(#mk-pi-pane)" stroke="#b9c9f5" strokeWidth="0.5" />
          <polygon points={quad(RIGHT, 0.12, 0.88, 0.14, 0.42)} fill="url(#mk-pi-pane)" stroke="#b0c1f0" strokeWidth="0.5" />
          <polygon className="mk-pi-light" points={quad(RIGHT, 0.18, 0.4, 0.2, 0.36)} fill="#ffd58a" />

          {/* shopfront glass */}
          <polygon className="mk-pi-glow" points={quad(LEFT, 0.1, 0.9, 0.64, 0.98)} fill="url(#mk-pi-glass)" />
          <polygon points={quad(RIGHT, 0.1, 0.9, 0.64, 0.98)} fill="url(#mk-pi-glass)" opacity="0.85" />
          <polygon points={quad(LEFT, 0.48, 0.52, 0.64, 0.98)} fill="#ffffff" opacity="0.7" />
          <polygon points={quad(RIGHT, 0.48, 0.52, 0.64, 0.98)} fill="#ffffff" opacity="0.55" />
          {/* awning */}
          <polygon points={quad(LEFT, 0.06, 0.94, 0.58, 0.64)} fill="#3f6cf0" />
          {/* gloss sweep */}
          <polygon className="mk-pi-shine" points={quad(LEFT, 0.1, 0.24, 0.14, 0.42)} fill="#ffffff" opacity="0.75" />
        </g>
        </g>
      </svg>
    </span>
  );
}

export function EnquiryIcon() {
  return (
    <span className="mk-hero-icon mk-hero-icon-enquiry" aria-hidden="true">
      <svg viewBox="0 0 64 64" focusable="false">
        <defs>
          <linearGradient id="mk-ei-back" x1="0.1" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#c6d3f5" />
          </linearGradient>
          <linearGradient id="mk-ei-front" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#6f97ff" stopOpacity="0.88" />
            <stop offset="1" stopColor="#1f4fd1" stopOpacity="0.96" />
          </linearGradient>
          <radialGradient id="mk-ei-halo" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#1f4fd1" stopOpacity="0.24" />
            <stop offset="1" stopColor="#1f4fd1" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="34" cy="44" rx="30" ry="16" fill="url(#mk-ei-halo)" />

        <g className="mk-ei-back">
          <path d="M11.26 33.89A18 15.5 0 1 1 18.39 39.05L8 46Z" fill="url(#mk-ei-back)" stroke="#a9bcf0" strokeWidth="1.2" strokeLinejoin="round" />
        </g>
        <g className="mk-ei-front">
          <path d="M46.03 49.5A19 16 0 1 1 53.56 44.18L56 57Z" fill="url(#mk-ei-front)" stroke="#9db6fb" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M26 27a15 11 0 0 1 18-6" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
          <g fill="#ffffff">
            <circle className="mk-ei-dot" cx="31" cy="35" r="2.4" />
            <circle className="mk-ei-dot" cx="38" cy="35" r="2.4" style={{ animationDelay: "0.18s" }} />
            <circle className="mk-ei-dot" cx="45" cy="35" r="2.4" style={{ animationDelay: "0.36s" }} />
          </g>
        </g>
      </svg>
    </span>
  );
}
