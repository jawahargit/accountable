import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Link } from "react-router-dom";

import type { Deal, PipelineColumn } from "../../api/types";
import { Plus } from "../../components/icons";
import { money } from "../../lib/format";
import { STAGE_BY_KEY, isOpen } from "../../lib/stages";
import { DealCard } from "./DealCard";

export function Column({
  column,
  cards,
  onOpen,
  onAdd,
}: {
  column: PipelineColumn;
  cards: Deal[];
  onOpen: (d: Deal) => void;
  onAdd: () => void;
}) {
  const s = STAGE_BY_KEY[column.stage];
  const { setNodeRef } = useDroppable({ id: `col:${column.stage}`, data: { stage: column.stage } });
  const open = isOpen(column.stage);
  return (
    <section ref={setNodeRef} className="col" data-testid={`column-${column.stage}`} aria-label={`${s.name} column`}>
      <header
        style={{ background: s.header, color: s.headerInk }}
        className={s.headerInk === "#FFFFFF" ? "dark" : undefined}
      >
        <div className="n">
          <h2>{s.name}</h2>
          <span data-testid="count">{column.count}</span>
        </div>
        <div className="v" data-testid="total">
          {money(column.total_cents)}
        </div>
        <div className="e" data-testid="expected">
          {open ? `${money(column.expected_cents)} expected` : "Last 90 days"}
        </div>
      </header>
      <div className="cards" data-testid="cards">
        <SortableContext id={column.stage} items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((d) => (
            <DealCard key={d.id} deal={d} onOpen={onOpen} />
          ))}
        </SortableContext>
      </div>
      {open ? (
        <button type="button" className="add" onClick={onAdd}>
          <Plus size={14} aria-hidden="true" /> Add deal
        </button>
      ) : (
        <Link className="more" to={`/deals?stage=${column.stage}&sort=close_date&order=desc`}>
          See all in Deals
        </Link>
      )}
    </section>
  );
}
