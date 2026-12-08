// Pieces shared by the record pages: the Edit and Delete buttons, and the short list of deals.
import { Link } from "react-router-dom";

import type { Deal } from "../api/types";
import { money, shortDate } from "../lib/format";
import { Pencil, TrashIcon } from "./icons";
import { EmptyState, LateBadge, StageBadge } from "./ui";

export function RecordActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="actions">
      <button type="button" className="btn secondary" onClick={onEdit}>
        <Pencil size={15} aria-hidden="true" /> Edit
      </button>
      <button type="button" className="btn secondary" onClick={onDelete}>
        <TrashIcon size={15} aria-hidden="true" /> Delete
      </button>
    </div>
  );
}

/** Deals as short rows linking to each deal, with a message when there are none. */
export function DealMiniList({ deals, empty, testId }: { deals: Deal[] | undefined; empty: string; testId: string }) {
  return (
    <div className="mini-list" data-testid={testId}>
      {deals?.length === 0 ? <EmptyState>{empty}</EmptyState> : null}
      {deals?.map((d) => (
        <Link key={d.id} to={`/deals/${d.id}`} className="mini-row">
          <div>
            <div className="t">{d.name}</div>
            <div className="r" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 2 }}>
              <StageBadge stage={d.stage} />
              <span className="mono">{shortDate(d.close_date)}</span>
              {d.late ? <LateBadge /> : null}
            </div>
          </div>
          <div className="v">{money(d.value_cents)}</div>
        </Link>
      ))}
    </div>
  );
}
