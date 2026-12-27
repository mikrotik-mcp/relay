import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";

const ease = [0.22, 0.8, 0.2, 1] as const;
const tracks = [
  "M184 111 99 69 Q90 65 80 70 L22 99",
  "M290 68 373 27 Q382 23 392 28 L489 75",
  "M341 132 401 161 Q410 166 420 161 L507 118",
  "M211 133 119 178 Q110 183 100 178 L23 141",
];
const lead = "M201 124 148 150 Q136 156 124 150 L97 137 Q85 131 73 137 L10 168";
const ports = [0, 1, 2, 3, 4, 5];

export function Chassis({ route = "" }: { route?: string }) {
  const id = useId();
  const still = useReducedMotion();
  const paint = (name: string) => "url(#" + id + name + ")";
  return (
    <svg
      className="chassis"
      aria-hidden="true"
      viewBox="0 0 520 216"
      fill="none"
    >
      <defs>
        <linearGradient id={id + "lid"} x2=".8" y2="1">
          <stop stopColor="#f4f8ff" />
          <stop offset=".46" stopColor="#fff" />
          <stop offset="1" stopColor="#d7e0ee" />
        </linearGradient>
        <linearGradient id={id + "face"} x2=".85" y2=".2">
          <stop stopColor="#8c9cbc" />
          <stop offset=".2" stopColor="#cbd6e8" />
          <stop offset="1" stopColor="#acbdd6" />
        </linearGradient>
        <radialGradient id={id + "shadow"}>
          <stop stopColor="#263956" stopOpacity=".35" />
          <stop offset="1" stopColor="#354863" stopOpacity="0" />
        </radialGradient>
        <pattern
          id={id + "grid"}
          width="18"
          height="9"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M1 1h.1m9 4.5h.1"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </pattern>
      </defs>
      <rect width="520" height="216" fill={paint("grid")} opacity=".22" />
      {tracks.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          stroke="currentColor"
          strokeWidth="1.4"
          initial={still ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, delay: i * 0.06, ease }}
        />
      ))}
      {[
        [80, 70],
        [401, 161],
        [387, 26],
        [99, 178],
        [463, 140],
        [61, 80],
      ].map(([x, y], i) => (
        <motion.circle
          key={x}
          cx={x}
          cy={y}
          r={i < 4 ? 4 : 2.5}
          fill="var(--surface)"
          stroke="currentColor"
          strokeWidth="2"
          initial={still ? false : { scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.23 + i * 0.055 }}
        />
      ))}
      <ellipse cx="268" cy="145" rx="151" ry="64" fill={paint("shadow")} />
      <motion.g
        initial={still ? false : { y: -14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.56, ease }}
      >
        <path d="m153 110 127 62q4 2 9 0l91-45v-13l-227-8Z" fill="#435571" />
        <path
          d="M150 80v27q0 5 5 7l124 60q5 3 10 0l89-44q5-2 5-7V90Z"
          fill={paint("face")}
          stroke="#7b90ae"
        />
        <path d="M284 137v38l94-45q5-2 5-7V90" fill="#768cae" />
        <g transform="matrix(1 .486 0 1 162 95)">
          {ports.map((i) => (
            <g key={i} transform={"translate(" + i * 18 + " 0)"}>
              <rect width="16" height="15" rx="1" fill="#f3f6fb" />
              <path d="M1 1h14v10h-4v3H5v-3H1Z" fill="#1b2840" />
              <path
                d="M2 9h12"
                stroke="#607493"
                strokeWidth="3"
                strokeDasharray="1 1"
              />
              <rect
                width="4"
                height="2"
                y="-4"
                rx=".7"
                fill={i === 2 ? "#ff5816" : "#576e8f"}
              />
            </g>
          ))}
        </g>
        <g transform="matrix(1 -.492 0 1 299 143)">
          {Array.from({ length: 15 }, (_, i) => (
            <path
              key={i}
              d={"M" + i * 4 + " 0v15"}
              stroke="#364a67"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
        </g>
        <path
          d="M154 77 245 32Q250 29 256 32L379 91Q387 95 379 99L289 144Q284 147 278 144L154 85Q146 81 154 77Z"
          fill={paint("lid")}
          stroke="#95a7c0"
        />
        <path
          d="M153 84 279 145Q284 148 290 145L380 99"
          stroke="white"
          strokeWidth="2"
        />
        <g transform="matrix(1 .48 -1 .5 250 42)">
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={"M" + i * 4 + " 0v23"}
              stroke="#94a7c1"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          ))}
          <path d="M61 49h10l10-10h-10zm0 5h10l-10 10H51Z" fill="#f66225" />
        </g>
      </motion.g>
      <motion.g
        key={route}
        initial={still ? false : "unplugged"}
        animate="plugged"
      >
        {[
          ["#a6350a", 6],
          ["#ff681d", 4],
        ].map(([stroke, width]) => (
          <motion.path
            key={stroke}
            d={lead}
            stroke={String(stroke)}
            strokeWidth={width}
            variants={{
              unplugged: { pathLength: 0 },
              plugged: { pathLength: 1 },
            }}
            transition={{ duration: 0.74, delay: 0.18, ease }}
          />
        ))}
        <motion.path
          d="m211 121-17 9-11-6v-8l17-8 11 5Z"
          fill="#c13b09"
          variants={{ unplugged: { opacity: 0 }, plugged: { opacity: 1 } }}
          transition={{ delay: 0.15 }}
        />
        <path d="m211 113-17 9-11-6 17-8Z" fill="#ff8546" />
        <path d="M183 116v8l11 6v-8Z" fill="#ff5c13" />
        {!still && (
          <motion.path
            d={lead}
            stroke="#fff4dd"
            strokeWidth="2"
            strokeLinecap="round"
            initial={{ pathLength: 0.085, pathOffset: 0, opacity: 0 }}
            animate={{ pathOffset: 0.92, opacity: [0, 1, 1, 0] }}
            transition={{ delay: 0.4, duration: 0.72, ease: "easeInOut" }}
          />
        )}
        <circle
          cx="78"
          cy="135"
          r="5"
          fill="#ff681d"
          stroke="#ffedd9"
          strokeWidth="2"
        />
      </motion.g>
    </svg>
  );
}

export function Meter({ value, limit }: { value: number; limit: number }) {
  return (
    <div className="meter" aria-hidden="true">
      <motion.div
        initial={useReducedMotion() ? false : { width: 0 }}
        animate={{
          width: (limit > 0 ? Math.min(100, (100 * value) / limit) : 0) + "%",
        }}
        transition={{ duration: 0.62, ease }}
      />
    </div>
  );
}

export function CpuReading({ value }: { value?: string }) {
  const still = useReducedMotion();
  const percent = Number(value?.match(/^CPU (\d{1,3})%/i)?.[1]);
  if (!(percent >= 0 && percent <= 100)) return null;
  return (
    <svg className="gauge" viewBox="0 0 124 86" aria-hidden="true">
      <path
        d="M12 63a50 50 0 0 1 100 0"
        fill="none"
        stroke="var(--wash)"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <motion.path
        d="M12 63a50 50 0 0 1 100 0"
        fill="none"
        stroke={percent === 0 ? "transparent" : "var(--hot)"}
        strokeWidth="9"
        strokeLinecap="round"
        initial={still ? false : { pathLength: 0 }}
        animate={{ pathLength: percent / 100 }}
        transition={{ duration: 0.72, ease }}
      />
      <motion.text
        key={percent}
        initial={still ? false : { y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.12, duration: 0.32, ease }}
        x="62"
        y="58"
        fontSize="24"
        fontWeight="580"
        textAnchor="middle"
        fill="currentColor"
      >
        {percent}%
      </motion.text>
      <text x="62" y="79" fontSize="14" textAnchor="middle" fill="var(--sub)">
        CPU
      </text>
    </svg>
  );
}
