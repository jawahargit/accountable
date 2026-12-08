// A tapering funnel: one band per open stage. A band's width follows the value in that stage and the
// stages after it, but never less than half the panel, so every label fits.
import type { FunnelBand } from "../../api/types";
import { money, plural, shortMoney } from "../../lib/format";
import { STAGE_BY_KEY } from "../../lib/stages";

export const FUNNEL_WIDTH = 420;
const BAND = 58;
const GAP = 6;

/** Top and bottom widths of each band. Never below half the funnel's width. */
export function bandWidths(bands: FunnelBand[], width = FUNNEL_WIDTH): { top: number; bottom: number }[] {
  const cum = bands.map((_, i) => bands.slice(i).reduce((t, b) => t + b.value_cents, 0));
  const total = cum[0] ?? 0;
  const scale = (v: number) => (0.5 + 0.5 * (total > 0 ? v / total : 1)) * width;
  return bands.map((_, i) => {
    const top = scale(cum[i]);
    const next = i < bands.length - 1 ? scale(cum[i + 1]) : top * 0.88;
    return { top, bottom: Math.max(width / 2, next) };
  });
}

export function Funnel({ bands }: { bands: FunnelBand[] }) {
  const widths = bandWidths(bands);
  const height = bands.length * (BAND + GAP) - GAP;
  return (
    <svg
      viewBox={`0 0 ${FUNNEL_WIDTH} ${height}`}
      width="100%"
      role="img"
      aria-label="Pipeline funnel: open deals by stage"
      style={{ marginTop: 12, display: "block" }}
    >
      {bands.map((b, i) => {
        const s = STAGE_BY_KEY[b.stage];
        const { top, bottom } = widths[i];
        const y = i * (BAND + GAP);
        const x1 = (FUNNEL_WIDTH - top) / 2;
        const x2 = (FUNNEL_WIDTH - bottom) / 2;
        const ink = b.stage === "negotiation" ? "#FFFFFF" : "#073B4C";
        return (
          <g key={b.stage} data-testid={`band-${b.stage}`} data-top={top} data-bottom={bottom}>
            <title>{`${s.name}: ${money(b.value_cents)}, ${plural(b.count, "deal")}, ${money(b.expected_cents)} expected`}</title>
            <polygon
              points={`${x1},${y} ${x1 + top},${y} ${x2 + bottom},${y + BAND} ${x2},${y + BAND}`}
              fill={b.stage === "negotiation" ? s.header : s.color}
              strokeLinejoin="round"
            />
            <text
              x={FUNNEL_WIDTH / 2}
              y={y + 25}
              textAnchor="middle"
              fontFamily="Instrument Sans"
              fontWeight={700}
              fontSize={14}
              fill={ink}
            >
              {s.name} · {money(b.value_cents)}
            </text>
            <text
              x={FUNNEL_WIDTH / 2}
              y={y + 43}
              textAnchor="middle"
              fontFamily="JetBrains Mono"
              fontSize={11}
              fill={ink}
            >
              {plural(b.count, "deal")} · {shortMoney(b.expected_cents)} expected
            </text>
          </g>
        );
      })}
    </svg>
  );
}
