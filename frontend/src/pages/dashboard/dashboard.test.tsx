import { render, screen } from "@testing-library/react";

import type { Dashboard, FunnelBand, MonthFigure } from "../../api/types";
import { FigureTiles } from "./FigureTiles";
import { FUNNEL_WIDTH, Funnel, bandWidths } from "./Funnel";
import { Greeting, attentionLine, greetingFor } from "./Greeting";
import { DealsWonTooltip } from "./DealsWonChart";
import { RevenueTooltip } from "./RevenueChart";

describe("Greeting", () => {
  it("changes with the time of day", () => {
    expect(greetingFor(new Date(2026, 11, 2, 7))).toBe("Good morning.");
    expect(greetingFor(new Date(2026, 11, 2, 11, 59))).toBe("Good morning.");
    expect(greetingFor(new Date(2026, 11, 2, 12))).toBe("Good afternoon.");
    expect(greetingFor(new Date(2026, 11, 2, 18))).toBe("Good evening.");
  });

  it("names overdue and late counts in plain words", () => {
    render(<Greeting now={new Date(2026, 11, 2, 9)} overdue={3} late={4} />);
    expect(screen.getByRole("heading")).toHaveTextContent("Good morning.");
    expect(screen.getByTestId("attention")).toHaveTextContent(
      "Wednesday 2 December. 3 follow-ups are overdue and 4 deals are running late.",
    );
    expect(attentionLine(1, 1)).toBe("1 follow-up is overdue and 1 deal is running late.");
    expect(attentionLine(0, 0)).toBe("Nothing is overdue and no deals are running late.");
    expect(attentionLine(2, 0)).toBe("2 follow-ups are overdue, and no deals are running late.");
    expect(attentionLine(0, 5)).toBe("No follow-ups are overdue, but 5 deals are running late.");
  });
});

describe("FigureTiles", () => {
  it("shows the API's figures", () => {
    const data = {
      revenue_won_cents: 103_350_000,
      deals_won: 27,
      deals_lost: 11,
      win_rate: 71,
      open_value_cents: 84_550_000,
      open_deals: 22,
      open_expected_cents: 27_610_000,
    } as Dashboard;
    render(<FigureTiles data={data} />);
    expect(screen.getByTestId("tile-revenue")).toHaveTextContent("$1,033,500");
    expect(screen.getByTestId("tile-revenue")).toHaveTextContent("27 deals won");
    expect(screen.getByTestId("tile-pipeline")).toHaveTextContent("$846K");
    expect(screen.getByTestId("tile-pipeline")).toHaveTextContent("22 open deals");
    expect(screen.getByTitle("$845,500")).toHaveTextContent("$846K"); // exact amount on hover
    expect(screen.getByTestId("tile-expected")).toHaveTextContent("$276K");
    expect(screen.getByTestId("tile-winrate")).toHaveTextContent("71%");
    expect(screen.getByTestId("tile-winrate")).toHaveTextContent("27 won, 11 lost");
  });
});

describe("Funnel", () => {
  const band = (stage: FunnelBand["stage"], value: number): FunnelBand => ({
    stage,
    name: stage,
    count: 1,
    value_cents: value,
    expected_cents: 0,
  });

  it("never draws a band narrower than half its width", () => {
    const cases = [
      [band("new", 100_000_000), band("qualified", 1), band("proposal", 0), band("negotiation", 1)],
      [band("new", 0), band("qualified", 0), band("proposal", 0), band("negotiation", 0)],
      [band("new", 5), band("qualified", 5), band("proposal", 5), band("negotiation", 5)],
    ];
    for (const bands of cases) {
      for (const w of bandWidths(bands)) {
        expect(w.top).toBeGreaterThanOrEqual(FUNNEL_WIDTH / 2);
        expect(w.bottom).toBeGreaterThanOrEqual(FUNNEL_WIDTH / 2);
        expect(w.top).toBeLessThanOrEqual(FUNNEL_WIDTH);
      }
    }
  });

  it("tapers with the value in each stage and the stages after it", () => {
    const w = bandWidths([band("new", 400), band("qualified", 300), band("proposal", 200), band("negotiation", 100)]);
    expect(w[0].top).toBe(FUNNEL_WIDTH);
    expect(w.map((x) => x.top)).toEqual([...w.map((x) => x.top)].sort((a, b) => b - a));
    expect(w[1].top).toBeCloseTo((0.5 + 0.5 * (600 / 1000)) * FUNNEL_WIDTH);
  });

  it("labels each band with its stage, value and deals", () => {
    render(
      <Funnel bands={[{ stage: "new", name: "New", count: 7, value_cents: 21_400_000, expected_cents: 2_140_000 }]} />,
    );
    expect(screen.getByText("New · $214,000")).toBeInTheDocument();
    expect(screen.getByText("7 deals · $21K expected")).toBeInTheDocument();
  });
});

describe("Chart tooltips", () => {
  const month: MonthFigure = { month: "2026-11", revenue_cents: 4_850_000, deals_won: 2, current: false };

  it("show the month's revenue", () => {
    const { container } = render(<RevenueTooltip active payload={[{ payload: month }]} />);
    expect(container).toHaveTextContent("November 2026");
    expect(container).toHaveTextContent("$48,500");
  });

  it("show the month's wins, saying when the month isn't over", () => {
    const { container } = render(<DealsWonTooltip active payload={[{ payload: { ...month, current: true } }]} />);
    expect(container).toHaveTextContent("November 2026, so far");
    expect(container).toHaveTextContent("2 deals won");
  });

  it("show nothing when not hovering", () => {
    expect(render(<RevenueTooltip active={false} />).container).toBeEmptyDOMElement();
    expect(render(<DealsWonTooltip active payload={[]} />).container).toBeEmptyDOMElement();
  });
});
