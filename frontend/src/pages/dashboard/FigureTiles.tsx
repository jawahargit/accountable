import type { Dashboard } from "../../api/types";
import { ProbabilityRing } from "../../components/ui";
import { money, plural, shortMoney } from "../../lib/format";

export function FigureTiles({ data }: { data: Dashboard }) {
  return (
    <section className="tiles" aria-label="Figures">
      <div className="tile sea" data-testid="tile-revenue">
        <div className="l">Revenue won, last 12 months</div>
        <div className="f">{money(data.revenue_won_cents)}</div>
        <div className="s">{plural(data.deals_won, "deal")} won</div>
      </div>
      <div className="tile mari" data-testid="tile-pipeline">
        <div className="l">Open pipeline</div>
        <div className="f" title={money(data.open_value_cents)}>
          {shortMoney(data.open_value_cents)}
        </div>
        <div className="s">{plural(data.open_deals, "open deal")}</div>
      </div>
      <div className="tile coral" data-testid="tile-expected">
        <div className="l">Expected revenue</div>
        <div className="f" title={money(data.open_expected_cents)}>
          {shortMoney(data.open_expected_cents)}
        </div>
        <div className="s">Value times probability</div>
      </div>
      <div className="tile white" data-testid="tile-winrate">
        <div className="l">Win rate, last 12 months</div>
        <div className="f">{data.win_rate}%</div>
        <div className="s">
          {data.deals_won} won, {data.deals_lost} lost
        </div>
        <div className="ring">
          <ProbabilityRing value={data.win_rate} color="#06D6A0" size={76} stroke={9} track="#EDF1F2" />
        </div>
      </div>
    </section>
  );
}
