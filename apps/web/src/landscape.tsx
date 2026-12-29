import { memo } from "react";

// Keep the silhouette identical between renders and across the two palettes.
const noise = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;

function Mast({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g fill="none" stroke="currentColor">
        <path d="M-19 2 -4 -142H4L19 2M0 -142V-180" strokeWidth="4" />
        <path
          d="M-16 -2 14 -29 -11 -54 9 -78 -7 -99 5 -118 -4 -140M16 -2 -14 -29 11 -54 -9 -78 7 -99 -5 -118 4 -140M-18 -143H18M-13 -120H13"
          strokeWidth="2"
        />
        <path
          d="M-14 -150v19M14 -150v19M-11 -127v14M11 -127v14"
          strokeWidth="5"
        />
        <path d="M-6 -113 -74 6M6 -113 74 25" />
      </g>
      <circle cy="-180" r="5" fill="#ff613b" />
      <g fill="none" stroke="var(--pulse)">
        <circle className="broadcast" cy="-180" r="9" />
        <circle className="broadcast echo" cy="-180" r="9" />
      </g>
    </g>
  );
}

export const Landscape = memo(function Landscape() {
  return (
    <svg
      className="sign-sky"
      viewBox="0 0 1440 940"
      preserveAspectRatio="xMinYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--zenith)" />
          <stop offset=".36" stopColor="var(--sky)" />
          <stop offset=".62" stopColor="var(--horizon)" />
        </linearGradient>
        <radialGradient id="sunlight">
          <stop stopColor="#ffdeb4" />
          <stop offset="1" stopColor="#ffca97" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lake" x2="0" y2="1">
          <stop stopColor="var(--water)" />
          <stop offset="1" stopColor="var(--slate)" />
        </linearGradient>
        <path
          id="pine"
          d="M0 -100 -7 -78 -4 -79 -12 -62 -7 -64 -17 -45 -11 -47 -22 -25 -15 -28 -27 -5 -2 -10 -2 0H2V-10L24 -6 15 -26 21 -24 10 -48 17 -44 7 -64 12 -61 4 -80 7 -78Z"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0H1440V940H0z" />
      <g className="sign-stars" fill="white">
        {Array.from({ length: 115 }, (_, i) => (
          <circle
            key={i}
            cx={noise(i) * 1430}
            cy={noise(i + 125) * 490}
            r={0.5 + noise(i + 321)}
            opacity={0.35 + noise(i + 81) * 0.65}
          />
        ))}
      </g>
      <g className="sign-day">
        <circle cx="495" cy="324" r="355" fill="url(#sunlight)" />
        <circle cx="495" cy="324" r="99" fill="#fffadc" />
        <path
          d="M65 225q8 -1 13 4 5 -8 16 -9M115 200q5 0 8 3 6 -6 12 -5M144 221q5 1 7 3 4 -4 10 -4"
          fill="none"
          stroke="#304758"
          strokeWidth="2"
        />
      </g>
      <path
        className="sign-night"
        d="M520 178a65 65 0 1 0 59 94 69 69 0 0 1 -59 -94"
        fill="#fff6da"
      />
      <g fill="#fff" opacity="var(--mist)">
        <path d="M0 306Q85 302 149 319L309 329H0ZM316 358l100 -6 57 4 167 5H300ZM491 290l102 -10 45 4 71 -16 170 8 98 18Z" />
        <path
          d="M0 399L110 382 360 406H0ZM682 210l125 -13 146 12Z"
          opacity=".58"
        />
      </g>
      <path
        fill="var(--far)"
        d="M0 428 130 391 208 441 310 466 376 433 422 450 461 425 507 448 625 377 675 399 752 340 810 373 864 361 1030 432 1200 313 1330 400 1440 364V725H0Z"
      />
      <path
        fill="var(--snow)"
        d="M581 404 625 377 675 399 752 340 810 373 864 361 923 387 864 376 838 391 808 383 766 379 751 363 741 380 712 387 680 418 629 392 628 406 608 398Z"
      />
      <path
        fill="var(--mid)"
        d="M0 337 84 380 152 404 217 454 280 448 315 480 415 511 462 496 560 535 608 520 682 466 712 473 839 406 909 455 1102 382 1284 486 1440 445V740H0Z"
      />
      <path
        fill="var(--slate)"
        d="M0 456 72 441 131 477 279 512 405 578 508 607 574 584 713 559 829 527 976 553 1182 485 1440 394V709H0Z"
      />
      <path fill="url(#lake)" d="M0 660H1440V940H0Z" />
      <g stroke="var(--shine)" opacity=".7">
        {Array.from({ length: 46 }, (_, i) => (
          <path
            key={i}
            d={`M${462 + noise(i) * 166} ${665 + i * 4}h${12 + noise(i + 77) * 80}`}
          />
        ))}
      </g>
      <g color="var(--ridge)">
        <Mast x={721} y={555} scale={0.57} />
        <path
          fill="currentColor"
          d="M346 668 554 624 619 575 693 550 739 550 812 530 921 475 1440 512V761L731 695 798 686 570 677 617 671Z"
        />
      </g>
      <g color="var(--near)">
        <Mast x={244} y={549} scale={1.16} />
        <path
          fill="currentColor"
          d="M0 485Q67 535 156 528L194 542 269 540 306 551 358 594 424 626 464 672 560 696 402 703 466 718 0 750Z"
        />
        {Array.from({ length: 89 }, (_, i) => (
          <use
            href="#pine"
            key={i}
            transform={`translate(${i * 5},${516 + Math.min(i, 53) * 0.75 + Math.max(i - 53, 0) * 3.42}) scale(${0.08 + noise(i) * 0.27})`}
            fill="currentColor"
          />
        ))}
      </g>
      <path
        fill="var(--near)"
        d="M1440 542 1186 612 907 668 753 749 575 791 406 827 342 940H1440Z"
      />
      <g fill="var(--forest)">
        <path d="M0 660 185 718 309 793 492 830 560 882 832 787 1440 660V940H0Z" />
        {Array.from({ length: 119 }, (_, i) => {
          const x = i * 9;
          const y = x < 490 ? 682 + x * 0.41 : 969 - (x - 490) * 0.46;
          return (
            <use
              href="#pine"
              key={i}
              transform={`translate(${x} ${y}) scale(${(0.45 + noise(i) * 1.12) * (1.55 - Math.min(1, x / 330))})`}
            />
          );
        })}
      </g>
    </svg>
  );
});
