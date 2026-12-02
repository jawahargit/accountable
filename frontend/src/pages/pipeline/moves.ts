// The pure logic of the board: which moves are allowed, where a dropped card lands, and what the
// figures become. The component only translates drag events into calls to these functions.
import { withFigures } from "../../api/hooks";
import type { Deal, MoveInput, Pipeline } from "../../api/types";
import { STAGE_BY_KEY, isOpen, type Stage } from "../../lib/stages";

/** Open cards can go anywhere; Won and Lost cards only move within their own column. */
export function canDrop(from: Stage, to: Stage): boolean {
  return isOpen(from) || from === to;
}

/** The ids of the cards above and below a position in a column, for the server's move request. */
export function neighbours(ids: number[], index: number): Pick<MoveInput, "above_id" | "below_id"> {
  return {
    above_id: index > 0 ? ids[index - 1] : null,
    below_id: index < ids.length ? ids[index] : null,
  };
}

/** A card as it will look in another stage: the stage's usual probability, today's date if closed. */
export function moved(card: Deal, to: Stage, today: string): Deal {
  if (card.stage === to) return card;
  const probability = STAGE_BY_KEY[to].probability;
  const open = isOpen(to);
  const close_date = open ? card.close_date : today;
  return {
    ...card,
    stage: to,
    probability,
    close_date,
    expected_cents: open ? Math.round((card.value_cents * probability) / 100) : 0,
    late: open && close_date < today,
  };
}

export interface MoveResult {
  next: Pipeline;
  move: MoveInput;
}

/**
 * Moves card `id` to column `to` at `index` (counted without the card itself).
 * Returns the board as it will be, and the request for the server, or null when nothing changes
 * or the move isn't allowed.
 */
export function applyMove(board: Pipeline, id: number, to: Stage, index: number, today: string): MoveResult | null {
  const from = board.columns.find((c) => c.cards.some((d) => d.id === id));
  if (!from) return null;
  const card = from.cards.find((d) => d.id === id)!;
  if (!canDrop(card.stage, to)) return null;

  const fromIndex = from.cards.findIndex((d) => d.id === id);
  if (from.stage === to && fromIndex === index) return null;

  const columns = board.columns.map((c) => ({ ...c, cards: c.cards.filter((d) => d.id !== id) }));
  const target = columns.find((c) => c.stage === to)!;
  const at = Math.max(0, Math.min(index, target.cards.length));
  const ids = target.cards.map((d) => d.id);
  target.cards = [...target.cards.slice(0, at), moved(card, to, today), ...target.cards.slice(at)];

  return {
    next: { ...board, ...withFigures(columns) },
    move: { stage: to, ...neighbours(ids, at) },
  };
}

/** Where each card is during a drag: column by column, as lists of ids. */
export type Layout = Record<Stage, number[]>;

export function layoutOf(board: Pipeline): Layout {
  return Object.fromEntries(board.columns.map((c) => [c.stage, c.cards.map((d) => d.id)])) as Layout;
}

export function columnOf(layout: Layout, id: number): Stage | null {
  for (const [stage, ids] of Object.entries(layout)) if (ids.includes(id)) return stage as Stage;
  return null;
}
