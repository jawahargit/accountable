import type { Deal, Pipeline } from "../../api/types";
import { STAGES, type Stage } from "../../lib/stages";
import { applyMove, canDrop, neighbours } from "./moves";

const TODAY = "2026-12-02";
let next = 1;
function card(
  stage: Stage,
  value: number,
  probability = STAGES.find((s) => s.key === stage)!.probability,
  close = "2027-01-10",
): Deal {
  const id = next++;
  return {
    id,
    name: `D${id}`,
    organization_id: 1,
    organization_name: "Acme",
    main_contact_id: null,
    main_contact_name: null,
    stage,
    value_cents: value,
    probability,
    expected_cents: ["won", "lost"].includes(stage) ? 0 : Math.round((value * probability) / 100),
    close_date: close,
    late: false,
    position: id,
    created_at: "",
    updated_at: "",
  };
}
function board(cards: Partial<Record<Stage, Deal[]>>): Pipeline {
  return {
    columns: STAGES.map((s) => {
      const cs = cards[s.key] ?? [];
      return { stage: s.key, name: s.name, count: cs.length, total_cents: 0, expected_cents: 0, cards: cs };
    }),
    open_deals: 0,
    open_value_cents: 0,
    open_expected_cents: 0,
    closed_since: "2026-09-03",
  };
}
const col = (p: Pipeline, s: Stage) => p.columns.find((c) => c.stage === s)!;
const ids = (p: Pipeline, s: Stage) => col(p, s).cards.map((c) => c.id);

describe("canDrop", () => {
  it("lets open cards go anywhere", () => {
    for (const to of STAGES) expect(canDrop("proposal", to.key)).toBe(true);
  });
  it("keeps Won and Lost cards in their own column", () => {
    expect(canDrop("won", "won")).toBe(true);
    expect(canDrop("won", "negotiation")).toBe(false);
    expect(canDrop("won", "lost")).toBe(false);
    expect(canDrop("lost", "new")).toBe(false);
  });
});

describe("neighbours", () => {
  it("names the cards above and below a drop point", () => {
    expect(neighbours([1, 2, 3], 0)).toEqual({ above_id: null, below_id: 1 });
    expect(neighbours([1, 2, 3], 1)).toEqual({ above_id: 1, below_id: 2 });
    expect(neighbours([1, 2, 3], 3)).toEqual({ above_id: 3, below_id: null });
    expect(neighbours([], 0)).toEqual({ above_id: null, below_id: null });
  });
});

describe("applyMove", () => {
  it("lands a card exactly where it was dropped in another column", () => {
    const a = card("new", 1_000_000),
      q1 = card("qualified", 100),
      q2 = card("qualified", 200);
    const r = applyMove(board({ new: [a], qualified: [q1, q2] }), a.id, "qualified", 1, TODAY)!;
    expect(ids(r.next, "qualified")).toEqual([q1.id, a.id, q2.id]);
    expect(ids(r.next, "new")).toEqual([]);
    expect(r.move).toEqual({ stage: "qualified", above_id: q1.id, below_id: q2.id });
    const moved = col(r.next, "qualified").cards[1];
    expect(moved.stage).toBe("qualified");
    expect(moved.probability).toBe(20);
    expect(moved.expected_cents).toBe(200_000);
  });

  it("moves within a column to the top, middle and bottom", () => {
    const [a, b, c] = [card("proposal", 1), card("proposal", 2), card("proposal", 3)];
    const p = board({ proposal: [a, b, c] });
    expect(ids(applyMove(p, c.id, "proposal", 0, TODAY)!.next, "proposal")).toEqual([c.id, a.id, b.id]);
    expect(applyMove(p, c.id, "proposal", 0, TODAY)!.move).toEqual({
      stage: "proposal",
      above_id: null,
      below_id: a.id,
    });
    expect(ids(applyMove(p, a.id, "proposal", 2, TODAY)!.next, "proposal")).toEqual([b.id, c.id, a.id]);
    expect(applyMove(p, a.id, "proposal", 2, TODAY)!.move).toEqual({
      stage: "proposal",
      above_id: c.id,
      below_id: null,
    });
    expect(ids(applyMove(p, a.id, "proposal", 1, TODAY)!.next, "proposal")).toEqual([b.id, a.id, c.id]);
  });

  it("does nothing when a card is dropped where it was", () => {
    const [a, b] = [card("new", 1), card("new", 2)];
    expect(applyMove(board({ new: [a, b] }), b.id, "new", 1, TODAY)).toBeNull();
  });

  it("drops into an empty column", () => {
    const a = card("new", 5);
    const r = applyMove(board({ new: [a] }), a.id, "negotiation", 0, TODAY)!;
    expect(ids(r.next, "negotiation")).toEqual([a.id]);
    expect(r.move).toEqual({ stage: "negotiation", above_id: null, below_id: null });
  });

  it("lets open cards into Won and Lost, dated today", () => {
    const a = card("negotiation", 1000, 60, "2027-02-01");
    const r = applyMove(board({ negotiation: [a] }), a.id, "won", 0, TODAY)!;
    const won = col(r.next, "won").cards[0];
    expect(won.probability).toBe(100);
    expect(won.close_date).toBe(TODAY);
    expect(won.expected_cents).toBe(0);
  });

  it("only lets Won and Lost cards move within their column", () => {
    const [w1, w2] = [card("won", 1), card("won", 2)];
    const p = board({ won: [w1, w2] });
    expect(applyMove(p, w1.id, "negotiation", 0, TODAY)).toBeNull();
    expect(applyMove(p, w1.id, "lost", 0, TODAY)).toBeNull();
    expect(ids(applyMove(p, w2.id, "won", 0, TODAY)!.next, "won")).toEqual([w2.id, w1.id]);
  });

  it("recomputes column totals, expected revenue and the board's figures", () => {
    const a = card("new", 1_000_000),
      b = card("new", 500_000),
      c = card("proposal", 2_000_000);
    const r = applyMove(board({ new: [a, b], proposal: [c] }), a.id, "proposal", 0, TODAY)!;
    expect(col(r.next, "new")).toMatchObject({ count: 1, total_cents: 500_000, expected_cents: 50_000 });
    expect(col(r.next, "proposal")).toMatchObject({ count: 2, total_cents: 3_000_000, expected_cents: 1_200_000 });
    expect(r.next.open_deals).toBe(3);
    expect(r.next.open_value_cents).toBe(3_500_000);
    expect(r.next.open_expected_cents).toBe(1_250_000);
    const won = applyMove(r.next, c.id, "won", 0, TODAY)!.next;
    expect(won.open_deals).toBe(2);
    expect(won.open_value_cents).toBe(1_500_000);
    expect(col(won, "won")).toMatchObject({ count: 1, total_cents: 2_000_000, expected_cents: 0 });
  });

  it("clears the late mark when a late card is won", () => {
    const late = { ...card("proposal", 100, 40, "2026-11-01"), late: true };
    const r = applyMove(board({ proposal: [late] }), late.id, "won", 0, TODAY)!;
    expect(col(r.next, "won").cards[0].late).toBe(false);
  });
});
