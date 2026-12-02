/**
 * Footer illustration: a quiet Mumbai skyline, drawn for Sambhaal. Left to
 * right: the Bandra–Worli Sea Link, a cluster of towers, the Rajabai Clock
 * Tower, the Taj Mahal Palace hotel, the Gateway of India and more towers,
 * over the harbour. Decorative only.
 *
 * Three tones of the brand blue give depth; it scales with the viewBox and is
 * cropped from the centre on narrow screens so the landmarks stay legible.
 */

const BACK = "#e3e9f6";
const MID = "#cdd8f0";
const FRONT = "#b4c4e8";
const WIN = "#f5f7fc";

function Windows({ x, y, cols, rows, dx = 7, dy = 9, w = 3, h = 4 }: { x: number; y: number; cols: number; rows: number; dx?: number; dy?: number; w?: number; h?: number }) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(<rect key={`${r}-${c}`} x={x + c * dx} y={y + r * dy} width={w} height={h} rx="0.6" />);
  return <g fill={WIN} opacity="0.85">{out}</g>;
}

export function CitySkyline({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 230" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mk-sky-sea" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#dbe3f4" />
          <stop offset="1" stopColor="#f5f6f8" />
        </linearGradient>
        <linearGradient id="mk-sky-fade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f5f6f8" stopOpacity="1" />
          <stop offset="0.06" stopColor="#f5f6f8" stopOpacity="0" />
          <stop offset="0.94" stopColor="#f5f6f8" stopOpacity="0" />
          <stop offset="1" stopColor="#f5f6f8" stopOpacity="1" />
        </linearGradient>
      </defs>

      {/* sun */}
      <circle cx="1010" cy="70" r="26" fill="#eaf0ff" />

      {/* far towers */}
      <g fill={BACK}>
        <rect x="360" y="70" width="34" height="130" rx="2" />
        <rect x="402" y="96" width="26" height="104" />
        <rect x="470" y="58" width="30" height="142" rx="3" />
        <rect x="960" y="78" width="30" height="122" rx="2" />
        <rect x="1040" y="58" width="28" height="142" rx="2" />
        <rect x="1120" y="96" width="40" height="104" />
        <rect x="700" y="112" width="40" height="88" />
      </g>

      {/* Bandra-Worli Sea Link */}
      <g stroke={FRONT} strokeLinecap="round" fill="none">
        <path d="M0 176 L330 176" strokeWidth="5" />
        {/* pylon: an inverted Y */}
        <path d="M160 176 L176 72 L192 176" strokeWidth="5" strokeLinejoin="round" />
        <path d="M176 72 L176 52" strokeWidth="5" />
        <g strokeWidth="1.1" opacity="0.9">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <path key={`l${i}`} d={`M176 ${62 + i * 6} L${172 - 18 - i * 19} 176`} />
          ))}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <path key={`r${i}`} d={`M176 ${62 + i * 6} L${180 + 18 + i * 19} 176`} />
          ))}
        </g>
        {/* piers */}
        <g strokeWidth="3">
          <path d="M40 178v22M100 178v22M250 178v22M310 178v22" />
        </g>
      </g>

      {/* towers, left cluster */}
      <g fill={MID}>
        <path d="M376 200V92q0-12 12-16 12 4 12 16v108z" />
        <path d="M410 200V86q0-14 13-18 13 4 13 18v114z" />
        <rect x="444" y="118" width="30" height="82" rx="2" />
        <rect x="508" y="100" width="34" height="100" rx="2" />
      </g>
      <Windows x={381} y={98} cols={3} rows={10} dx={6} />
      <Windows x={415} y={92} cols={3} rows={11} dx={7} />
      <Windows x={449} y={124} cols={3} rows={7} dx={8} />
      <Windows x={513} y={106} cols={4} rows={9} dx={7} />

      {/* Rajabai Clock Tower */}
      <g fill={FRONT}>
        <rect x="566" y="96" width="26" height="104" />
        <rect x="562" y="122" width="34" height="6" />
        <rect x="570" y="68" width="18" height="30" />
        <path d="M570 68 L579 30 L588 68z" />
        <path d="M566 96 l4-6 4 6zM588 96 l4-6 4 6z" />
        <rect x="550" y="150" width="58" height="50" />
      </g>
      <circle cx="579" cy="82" r="5" fill={WIN} />
      <path d="M579 82v-3M579 82h2.5" stroke={FRONT} strokeWidth="1" strokeLinecap="round" />
      <Windows x={572} y={104} cols={2} rows={2} dx={10} dy={12} w={4} h={7} />
      <Windows x={556} y={158} cols={6} rows={3} dx={9} dy={12} w={4} h={6} />

      {/* Taj Mahal Palace hotel */}
      <g fill={MID}>
        <rect x="630" y="122" width="200" height="78" />
        {/* central dome */}
        <path d="M698 122 q0-34 32-40 32 6 32 40z" />
        <rect x="726" y="72" width="8" height="12" />
        <path d="M726 72 l4-8 4 8z" />
        {/* corner turrets */}
        <path d="M630 122 q0-14 11-17 11 3 11 17z" />
        <path d="M808 122 q0-14 11-17 11 3 11 17z" />
        <path d="M668 122 q0-9 8-11 8 2 8 11z" />
        <path d="M776 122 q0-9 8-11 8 2 8 11z" />
      </g>
      <g fill={WIN} opacity="0.9">
        {[0, 1, 2, 3].map((r) =>
          Array.from({ length: 16 }).map((_, c) => <path key={`${r}-${c}`} d={`M${638 + c * 12} ${140 + r * 15}v-5q0-3 3-3t3 3v5z`} />),
        )}
      </g>

      {/* Gateway of India */}
      <g fill={FRONT}>
        <path d="M850 200V118h84v82h-24v-38q0-18-18-22-18 4-18 22v38z" />
        <rect x="846" y="110" width="92" height="9" />
        <rect x="846" y="98" width="14" height="12" />
        <rect x="878" y="98" width="28" height="12" />
        <rect x="924" y="98" width="14" height="12" />
        <path d="M846 98 q7-12 14 0zM924 98 q7-12 14 0zM878 98 q14-16 28 0z" />
        <rect x="836" y="150" width="14" height="50" />
        <rect x="934" y="150" width="14" height="50" />
      </g>
      <Windows x={856} y={126} cols={2} rows={2} dx={64} dy={14} w={4} h={8} />

      {/* towers, right cluster */}
      <g fill={MID}>
        <rect x="972" y="104" width="32" height="96" rx="2" />
        <path d="M1014 200V80l16-10 16 10v120z" />
        <rect x="1062" y="122" width="26" height="78" />
        <rect x="1098" y="92" width="34" height="108" rx="3" />
        <rect x="1142" y="132" width="34" height="68" />
      </g>
      <Windows x={977} y={110} cols={4} rows={9} dx={7} />
      <Windows x={1020} y={86} cols={3} rows={12} dx={8} />
      <Windows x={1103} y={98} cols={4} rows={10} dx={7} />
      <Windows x={1147} y={138} cols={4} rows={6} dx={7} />

      {/* promenade and harbour */}
      <rect x="330" y="198" width="870" height="4" fill={FRONT} />
      <rect x="0" y="200" width="1200" height="30" fill="url(#mk-sky-sea)" />
      <g stroke="#cdd8f0" strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.8">
        <path d="M60 212h40M180 218h56M420 210h36M610 216h48M820 212h30M960 219h52M1100 212h38" />
      </g>

      {/* a few gulls */}
      <g stroke="#b4c4e8" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M262 64q5-5 10 0 5-5 10 0" />
        <path d="M296 48q4-4 8 0 4-4 8 0" />
        <path d="M880 52q4-4 8 0 4-4 8 0" />
      </g>

      {/* soften both ends into the page */}
      <rect x="0" y="0" width="1200" height="230" fill="url(#mk-sky-fade)" />
    </svg>
  );
}
