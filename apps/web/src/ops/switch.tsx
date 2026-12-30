import { useId } from "react";

// Decorative wiring, independent of the connected fleet and sampling status.
export function SwitchArt() {
  const id = useId();
  return (
    <svg
      className="op-switch"
      viewBox="0 0 530 228"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + "lid"} x1="0" x2="1" y1="0" y2=".6">
          <stop stopColor="#5186c8" />
          <stop offset=".42" stopColor="#29569a" />
          <stop offset="1" stopColor="#112451" />
        </linearGradient>
        <linearGradient id={id + "front"}>
          <stop stopColor="#16345d" />
          <stop offset=".65" stopColor="#14284c" />
          <stop offset="1" stopColor="#091935" />
        </linearGradient>
        <pattern
          id={id + "mesh"}
          width="56"
          height="28"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 0 56 28M0 28 56 0"
            stroke="#77baff"
            strokeOpacity=".15"
            strokeWidth=".7"
          />
          <circle cx="28" cy="14" r="1" fill="#88c3ff" opacity=".48" />
        </pattern>
      </defs>
      <rect width="530" height="228" fill={`url(#${id}mesh)`} />
      {[
        "M0 56 56 84 112 56 224 112",
        "M28 210 112 168 112 140 196 98",
        "M168 0 224 28 224 56 280 84",
        "M530 15 448 56 420 42 336 84",
        "M530 139 476 112 420 140 364 112",
        "M420 238 364 210 364 182 308 154",
      ].map((d, i) => (
        <g key={d} strokeLinecap="round" strokeLinejoin="round">
          <path d={d} stroke="#3989fa" strokeWidth="5" opacity=".13" />
          <path d={d} stroke="#5d9fed" strokeWidth="1.3" />
          <path
            d={d}
            className="op-packet"
            stroke={i % 2 ? "#71f3e5" : "#b9eaff"}
            strokeWidth="2.4"
            style={{ animationDelay: -i * 0.61 + "s" }}
          />
        </g>
      ))}
      {[
        [112, 56],
        [112, 168],
        [224, 28],
        [448, 56],
        [420, 140],
        [364, 210],
      ].map(([x, y]) => (
        <g key={y + "-" + x} transform={`translate(${x} ${y}) scale(1 .55)`}>
          <circle r="13" stroke="#72b4ff" opacity=".36" />
          <circle r="7" stroke="#85c9ff" fill="#122854" strokeWidth="2" />
          <circle r="3" fill="#aff7ff" />
        </g>
      ))}
      <path
        d="M182 155 280 106 378 155 280 204Z"
        fill="#081229"
        stroke="#5497f1"
        strokeDasharray="4 5"
      />
      {[2, 1, 0].map((level) => (
        <g key={level} transform={`translate(280 ${64 + level * 32})`}>
          <g
            className="op-switch-layer"
            style={{ animationDelay: level * 55 + "ms" }}
          >
            <path
              d="M-94 0v19q0 4 5 7l83 41q6 3 12 0l83-41q5-3 5-7V0"
              fill="#0b1830"
              stroke="#6b9adb"
            />
            <path
              d="M-94 0v19q0 4 5 7l83 41 6 1V46Z"
              fill={`url(#${id}front)`}
              stroke="#5686be"
            />
            <path
              d="M-90-4-7-45q7-3 14 0L90-4q8 4 0 8L7 45q-7 3-14 0L-90 4q-8-4 0-8Z"
              stroke="#92caff"
              strokeWidth="1.4"
              fill={`url(#${id}lid)`}
            />
            <g transform="translate(-84 14) skewY(26.56)">
              {Array.from({ length: 7 }, (_, i) => (
                <g key={i} transform={`translate(${i * 10} 0)`}>
                  <rect
                    width="7"
                    height="8"
                    rx="1"
                    fill="#050e22"
                    stroke="#5180bb"
                    strokeWidth=".8"
                  />
                  <path
                    d="M1 1h5"
                    stroke={(i + level) % 3 ? "#69f1cf" : "#4591ff"}
                    strokeWidth="1.6"
                  />
                </g>
              ))}
            </g>
            <g transform="translate(11 49) skewY(-26.56)">
              <rect y="1" width="17" height="3" rx="1.5" fill="#85f8d3" />
              <path
                d="M25 0v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6"
                stroke="#284165"
                strokeWidth="2"
              />
            </g>
            {!level && (
              <g transform="scale(1 .5) rotate(45)">
                <rect
                  x="-40"
                  y="-40"
                  width="80"
                  height="80"
                  rx="20"
                  stroke="#bce3ff"
                  strokeOpacity=".45"
                  strokeWidth="1.6"
                />
                {[0, 90, 180, 270].map((a) => (
                  <path
                    key={a}
                    transform={`rotate(${a})`}
                    d="M0-8v-20m-9 9 9-9 9 9"
                    stroke="#d3f2ff"
                    strokeWidth="4.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            )}
          </g>
        </g>
      ))}
    </svg>
  );
}
