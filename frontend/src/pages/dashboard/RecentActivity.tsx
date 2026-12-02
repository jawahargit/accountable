import type { Activity } from "../../api/types";
import { TypeIcon } from "../../components/Timeline";
import { EmptyState } from "../../components/ui";
import { when } from "../../lib/format";
import { Relation } from "./FollowUps";

export function RecentActivity({ items, now }: { items: Activity[]; now: Date }) {
  if (items.length === 0) return <EmptyState>Nothing logged yet.</EmptyState>;
  return (
    <ul className="list" aria-label="Recent activity">
      {items.map((a) => (
        <li key={a.id} className="item" data-testid="recent" data-type={a.type}>
          <TypeIcon type={a.type} />
          <div style={{ minWidth: 0 }}>
            <div className="t">{a.description}</div>
            <div className="r">
              <Relation a={a} /> · {when(a.occurred_at, now)}
            </div>
          </div>
          <span />
        </li>
      ))}
    </ul>
  );
}
