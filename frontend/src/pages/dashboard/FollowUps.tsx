import { Link } from "react-router-dom";
import { toast } from "sonner";

import { useMarkDone } from "../../api/hooks";
import type { Activity } from "../../api/types";
import { EmptyState } from "../../components/ui";
import { dueLabel, longDate } from "../../lib/format";

export function Relation({ a }: { a: Activity }) {
  if (a.deal_id) {
    return (
      <>
        <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>
        {a.organization_name ? ` · ${a.organization_name}` : ""}
      </>
    );
  }
  return (
    <>
      <Link to={`/contacts/${a.contact_id}`}>{a.contact_name}</Link>
      {a.organization_name ? ` · ${a.organization_name}` : ""}
    </>
  );
}

export function FollowUps({ items, today }: { items: Activity[]; today: Date }) {
  const markDone = useMarkDone();
  if (items.length === 0) {
    return <EmptyState>No follow-ups due. Log an activity with a follow-up date to see it here.</EmptyState>;
  }
  return (
    <ul className="list" aria-label="Follow-ups">
      {items.map((a) => {
        const overdue = a.follow_up_state === "overdue";
        return (
          <li
            key={a.id}
            className={`item ${overdue ? "late" : ""}`}
            data-testid="follow-up"
            data-state={a.follow_up_state ?? ""}
          >
            <input
              type="checkbox"
              className="done-box"
              aria-label={`Mark "${a.description}" done`}
              onChange={() =>
                markDone.mutate(
                  { id: a.id, done: true },
                  { onSuccess: () => toast.success("Follow-up marked done"), onError: (e) => toast.error(e.message) },
                )
              }
            />
            <div style={{ minWidth: 0 }}>
              <div className="t">{a.description}</div>
              <div className="r">
                <Relation a={a} />
              </div>
            </div>
            <span className="d" title={longDate(a.follow_up_date!)}>
              {overdue ? <span className="sr-only">Overdue by </span> : <span className="sr-only">Due </span>}
              {dueLabel(a.follow_up_date!, today)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
