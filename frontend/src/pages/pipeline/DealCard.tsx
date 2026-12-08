import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { HTMLAttributes, KeyboardEvent } from "react";

import type { Deal } from "../../api/types";
import { Clock } from "../../components/icons";
import { ProbabilityRing } from "../../components/ui";
import { money, shortDate } from "../../lib/format";
import { STAGE_BY_KEY } from "../../lib/stages";

export function CardBody({ deal }: { deal: Deal }) {
  const s = STAGE_BY_KEY[deal.stage];
  return (
    <>
      <div className="val">{money(deal.value_cents)}</div>
      <div className="dn">{deal.name}</div>
      <div className="org">{deal.organization_name}</div>
      <div className="ft">
        {deal.late ? (
          <span className="late" data-testid="late">
            <Clock size={12} aria-hidden="true" />
            Late, {shortDate(deal.close_date)}
          </span>
        ) : (
          <span>{shortDate(deal.close_date)}</span>
        )}
        <span className="prob" data-testid="probability">
          <ProbabilityRing value={deal.probability} color={deal.stage === "lost" ? "#A3B4BA" : s.text} />
          {deal.probability}%
        </span>
      </div>
    </>
  );
}

export function DealCard({ deal, onOpen }: { deal: Deal; onOpen: (d: Deal) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    data: { stage: deal.stage },
  });
  const style = { transform: CSS.Translate.toString(transform), transition };
  // dnd-kit's attributes make the card a focusable button; Enter opens it, and its own keys pick it up.
  const props: HTMLAttributes<HTMLDivElement> = {
    ...attributes,
    ...listeners,
    "aria-roledescription": "Deal card",
    "aria-label": `${deal.name}, ${deal.organization_name}, ${money(deal.value_cents)}, ${deal.probability}%${deal.late ? ", late" : ""}. Press Enter to open, Space to pick up.`,
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter") onOpen(deal);
    listeners?.onKeyDown?.(e);
  };
  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="slot"
        data-testid="drop-slot"
        data-slot-id={deal.id}
        {...props}
        role="button"
        tabIndex={0}
        onKeyDown={onKeyDown}
      />
    );
  }
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`card ${deal.late ? "is-late" : ""}`}
      data-testid="deal-card"
      data-deal-id={deal.id}
      {...props}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(deal)}
      onKeyDown={onKeyDown}
    >
      <CardBody deal={deal} />
    </div>
  );
}
