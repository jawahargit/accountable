// A record's timeline, newest first. Stage changes are shorter and have no buttons.
import { Link } from "react-router-dom";

import type { Activity, EntryType } from "../api/types";
import { daysLate, longDate, parseDateTime, shortDate, when } from "../lib/format";
import { ArrowRight, CalendarDays, Mail, Pencil, Phone, StickyNote, TrashIcon } from "./icons";
import { EmptyState } from "./ui";

const ICONS: Record<EntryType, typeof Mail> = {
  note: StickyNote,
  call: Phone,
  email: Mail,
  meeting: CalendarDays,
  stage_change: ArrowRight,
};
const TYPE_NAME: Record<EntryType, string> = {
  note: "Note",
  call: "Call",
  email: "Email",
  meeting: "Meeting",
  stage_change: "Stage change",
};

export function TypeIcon({ type }: { type: EntryType }) {
  const Icon = ICONS[type];
  return (
    <span className={`type-icon ${type === "stage_change" ? "stage" : ""}`} title={TYPE_NAME[type]}>
      <Icon size={14} aria-hidden="true" />
      <span className="sr-only">{TYPE_NAME[type]}</span>
    </span>
  );
}

export function overdueLabel(date: string, today: Date): string {
  const n = daysLate(date, today);
  return n === 1 ? "1 day overdue" : `${n} days overdue`;
}

export function newestFirst(entries: Activity[]): Activity[] {
  return [...entries].sort((a, b) => {
    const t = parseDateTime(b.occurred_at).getTime() - parseDateTime(a.occurred_at).getTime();
    return t !== 0 ? t : b.id - a.id;
  });
}

export function Timeline({
  entries,
  showDeal = false,
  today = new Date(),
  onEdit,
  onDelete,
  onToggleDone,
}: {
  entries: Activity[];
  showDeal?: boolean;
  today?: Date;
  onEdit?: (a: Activity) => void;
  onDelete?: (a: Activity) => void;
  onToggleDone?: (a: Activity, done: boolean) => void;
}) {
  if (entries.length === 0) {
    return <EmptyState>Nothing logged yet. Log a call, email, meeting or note to start the timeline.</EmptyState>;
  }
  return (
    <ol className="timeline" aria-label="Timeline" style={{ listStyle: "none", padding: 0 }}>
      {newestFirst(entries).map((a) => {
        const stage = a.type === "stage_change";
        const overdue = a.follow_up_state === "overdue";
        return (
          <li
            key={a.id}
            className={`entry ${stage ? "stage" : ""} ${overdue ? "overdue" : ""}`}
            data-testid="timeline-entry"
            data-type={a.type}
          >
            <TypeIcon type={a.type} />
            <div style={{ minWidth: 0 }}>
              <div className="t">{a.description}</div>
              <div className="r">
                {when(a.occurred_at, today)}
                {showDeal && a.deal_id ? (
                  <>
                    {" · "}
                    <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>
                  </>
                ) : null}
              </div>
              {!stage && a.follow_up_date ? (
                <div className="fu">
                  <input
                    type="checkbox"
                    className="done-box"
                    checked={a.done}
                    aria-label={`Mark "${a.description}" done`}
                    onChange={(e) => onToggleDone?.(a, e.target.checked)}
                  />
                  <span>{a.done ? "Follow-up done" : "Follow up"}</span>
                  <span className="when" title={longDate(a.follow_up_date)}>
                    {overdue ? overdueLabel(a.follow_up_date, today) : shortDate(a.follow_up_date, today)}
                  </span>
                  {overdue ? <span className="badge overdue">Overdue</span> : null}
                </div>
              ) : null}
            </div>
            {stage ? (
              <span />
            ) : (
              <div className="entry-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Edit "${a.description}"`}
                  onClick={() => onEdit?.(a)}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Delete "${a.description}"`}
                  onClick={() => onDelete?.(a)}
                >
                  <TrashIcon size={15} />
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
