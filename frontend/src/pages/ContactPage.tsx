import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { useContact, useDeals } from "../api/hooks";
import { DeleteDialog } from "../components/DeleteDialog";
import { Mail, Pencil, Plus, TrashIcon } from "../components/icons";
import { TimelinePanel } from "../components/TimelinePanel";
import { EmptyState, ErrorBox, LateBadge, Loading, Panel, StageBadge, StatusBadge } from "../components/ui";
import { ContactForm } from "../forms/ContactForm";
import { DealForm } from "../forms/DealForm";
import { money, shortDate } from "../lib/format";
import { NotFound } from "./NotFound";

export function ContactPage() {
  const id = Number(useParams().id);
  const contact = useContact(id);
  const deals = useDeals({ main_contact_id: id, page_size: 100, sort: "close_date" }, Number.isFinite(id));
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingDeal, setAddingDeal] = useState(false);

  if (contact.isLoading) return <Loading />;
  if ((contact.error as { status?: number } | null)?.status === 404 || !Number.isFinite(id)) return <NotFound what="contact" />;
  if (contact.error || !contact.data) return <ErrorBox error={contact.error} />;
  const c = contact.data;

  return (
    <>
      <Panel style={{ marginBottom: 20 }}>
        <div className="record-head" style={{ marginBottom: 0 }}>
          <div>
            <Link to="/contacts" className="muted" style={{ fontSize: 12, fontWeight: 500 }}>
              Contacts
            </Link>
            <h1>
              {c.name} <StatusBadge status={c.status} />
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
            <dt>Job title</dt>
            <dd>{c.job_title ?? "—"}</dd>
          </div>
          <div className="fact">
            <dt>Organization</dt>
            <dd>{c.organization_id ? <Link to={`/organizations/${c.organization_id}`}>{c.organization_name}</Link> : "No organization"}</dd>
          </div>
          <div className="fact">
            <dt>Email</dt>
            <dd>
              {c.email ? (
                <a href={`mailto:${c.email}`} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  <Mail size={14} aria-hidden="true" />
                  {c.email}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div className="fact">
            <dt>Phone</dt>
            <dd>{c.phone ?? "—"}</dd>
          </div>
        </dl>
      </Panel>

      <div className="record-grid">
        <Panel
          title="Deals"
          aside={
            c.organization_id ? (
              <button type="button" className="btn secondary small" onClick={() => setAddingDeal(true)}>
                <Plus size={15} aria-hidden="true" /> Add deal
              </button>
            ) : null
          }
        >
          <div className="mini-list" data-testid="contact-deals">
            {deals.data?.items.length === 0 ? <EmptyState>{c.first_name} isn't the main contact on any deals.</EmptyState> : null}
            {deals.data?.items.map((d) => (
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
        </Panel>
        <TimelinePanel kind="contacts" id={c.id} name={c.name} />
      </div>

      {editing ? <ContactForm open contact={c} onClose={() => setEditing(false)} /> : null}
      {addingDeal ? (
        <DealForm open organizationId={c.organization_id} contactId={c.id} onClose={() => setAddingDeal(false)} />
      ) : null}
      <DeleteDialog kind="contacts" id={deleting ? c.id : null} onClose={() => setDeleting(false)} onDeleted={() => navigate("/contacts")} />
    </>
  );
}
