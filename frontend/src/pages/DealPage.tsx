import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { useDeal, useSaveDeal } from "../api/hooks";
import { DeleteDialog } from "../components/DeleteDialog";
import { Pencil, TrashIcon } from "../components/icons";
import { TimelinePanel } from "../components/TimelinePanel";
import { ErrorBox, LateBadge, Loading, Panel, ProbabilityRing, StageBadge } from "../components/ui";
import { DealForm } from "../forms/DealForm";
import { longDate, money } from "../lib/format";
import { STAGES, STAGE_BY_KEY, isOpen, type Stage } from "../lib/stages";
import { NotFound } from "./NotFound";

export function DealPage() {
  const id = Number(useParams().id);
  const deal = useDeal(id);
  const save = useSaveDeal();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (deal.isLoading) return <Loading />;
  if ((deal.error as { status?: number } | null)?.status === 404 || !Number.isFinite(id)) return <NotFound what="deal" />;
  if (deal.error || !deal.data) return <ErrorBox error={deal.error} />;
  const d = deal.data;
  const open = isOpen(d.stage);

  const changeStage = (stage: Stage) => {
    if (stage === d.stage) return;
    save.mutate(
      { id: d.id, data: { stage } },
      {
        onSuccess: () => toast.success(`Moved to ${STAGE_BY_KEY[stage].name}`),
        onError: (e) => toast.error(e.message),
      },
    );
  };

  return (
    <>
      <Panel style={{ marginBottom: 20 }}>
        <div className="record-head" style={{ marginBottom: 0 }}>
          <div>
            <Link to="/deals" className="muted" style={{ fontSize: 12, fontWeight: 500 }}>
              Deals
            </Link>
            <h1>
              {d.name} <StageBadge stage={d.stage} />
              {d.late ? <LateBadge /> : null}
            </h1>
          </div>
          <div className="actions">
            <button type="button" className="btn secondary" onClick={() => setEditing(true)}>
              <Pencil size={15} aria-hidden="true" /> Edit
            </button>
            <button type="button" className="btn secondary" onClick={() => setDeleting(true)}>
              <TrashIcon size={15} aria-hidden="true" /> Delete
            </button>
          </div>
        </div>
        <dl className="facts">
          <div className="fact">
            <dt>Value</dt>
            <dd className="mono" data-testid="deal-value">{money(d.value_cents)}</dd>
          </div>
          <div className="fact">
            <dt>Probability of close</dt>
            <dd className="mono" style={{ display: "flex", alignItems: "center", gap: 6 }} data-testid="deal-probability">
              <ProbabilityRing value={d.probability} color={STAGE_BY_KEY[d.stage].text} />
              {d.probability}%
            </dd>
          </div>
          <div className="fact">
            <dt>Expected revenue</dt>
            <dd className="mono">{money(d.expected_cents)}</dd>
          </div>
          <div className="fact">
            <dt>{open ? "Expected close date" : "Close date"}</dt>
            <dd className="mono" style={d.late ? { color: "var(--raspberry-text)" } : undefined}>
              {longDate(d.close_date)}
            </dd>
          </div>
          <div className="fact">
            <dt>Organization</dt>
            <dd>
              <Link to={`/organizations/${d.organization_id}`}>{d.organization_name}</Link>
            </dd>
          </div>
          <div className="fact">
            <dt>Main contact</dt>
            <dd>{d.main_contact_id ? <Link to={`/contacts/${d.main_contact_id}`}>{d.main_contact_name}</Link> : "No main contact"}</dd>
          </div>
        </dl>
        {open ? (
          <div className="stage-select" role="group" aria-label="Stage">
            {STAGES.map((s) => {
              const current = s.key === d.stage;
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={current}
                  disabled={save.isPending}
                  onClick={() => changeStage(s.key)}
                  style={current ? { background: s.header, color: s.headerInk } : undefined}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="muted" style={{ marginTop: 18, fontSize: 13 }}>
            {STAGE_BY_KEY[d.stage].name} is final. To revive the sale, add a new deal.
          </p>
        )}
      </Panel>

      <TimelinePanel kind="deals" id={d.id} name={d.name} />

      {editing ? <DealForm open deal={d} onClose={() => setEditing(false)} /> : null}
      <DeleteDialog kind="deals" id={deleting ? d.id : null} onClose={() => setDeleting(false)} onDeleted={() => navigate("/deals")} />
    </>
  );
}
