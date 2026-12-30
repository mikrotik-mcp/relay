import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function ToolArt({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <svg
      className="op-echo"
      viewBox="0 0 300 140"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      {[36, 55, 76, 103, 133].map((r, i) => (
        <circle
          key={r}
          cx="178"
          cy="70"
          r={r}
          opacity={0.4 - i * 0.063}
          strokeDasharray={i % 2 ? "2 4" : undefined}
        />
      ))}
      <path
        d="M0 70h52l17-17h39l17 17h17m72 0h19l16-16h55M178 0v34m0 72v34"
        opacity=".42"
      />
      <path
        className="op-packet"
        d="M0 70h52l17-17h39l17 17h17"
        strokeWidth="2"
      />
      {[
        [69, 53],
        [178, 15],
        [233, 70],
        [136, 112],
        [249, 54],
        [90, 123],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={3} fill="currentColor" />
      ))}
      <circle cx="178" cy="70" r="32" fill="currentColor" opacity=".15" />
      <Icon x={162} y={54} width={32} height={32} strokeWidth={1.5} />
    </svg>
  );
}

export function ToolNotice({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="op-notice">
      <span className="op-symbol">
        <Icon />
      </span>
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}
