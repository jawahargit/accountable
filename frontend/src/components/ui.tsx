// Small shared building blocks: page header, panels, badges, the probability ring, empty states.
import type { ReactNode } from "react";

import type { ContactStatus } from "../api/types";
import { STAGE_BY_KEY, type Stage } from "../lib/stages";
import { Clock } from "./icons";

export function PageHeader({
  title,
  subtitle,
  actions,
  crumb,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  crumb?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        {crumb}
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="actions">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
  className = "",
  ...rest
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`panel ${className}`} {...rest}>
      {title ? (
        <h2 className="panel-title">
          <span>{title}</span>
          {aside}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function StageBadge({ stage }: { stage: Stage }) {
  const s = STAGE_BY_KEY[stage];
  return (
    <span className="badge" style={{ background: s.tint, color: s.text }} data-stage={stage}>
      {s.name}
    </span>
  );
}

const STATUS_LABEL: Record<ContactStatus, string> = { lead: "Lead", qualified: "Qualified", customer: "Customer" };
const STATUS_TONE: Record<ContactStatus, string> = {
  lead: "lead",
  qualified: "qualified-status",
  customer: "customer",
};

export function StatusBadge({ status }: { status: ContactStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}
export const statusLabel = (s: ContactStatus) => STATUS_LABEL[s];

export function LateBadge() {
  return (
    <Badge tone="late">
      <Clock size={12} aria-hidden="true" />
      Late
    </Badge>
  );
}

/** A small ring filled to a percentage, in the given color. */
export function ProbabilityRing({
  value,
  color,
  size = 16,
  stroke = 3,
  track = "#E3EAEC",
}: {
  value: number;
  color: string;
  size?: number;
  stroke?: number;
  track?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = (c * Math.max(0, Math.min(100, value))) / 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      {filled > 0 ? (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      ) : null}
    </svg>
  );
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading" role="status">
      {label}…
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
  return (
    <div className="error-box" role="alert">
      {message}
    </div>
  );
}
