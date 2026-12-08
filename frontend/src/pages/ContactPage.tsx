import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { isNotFound } from "../api/client";
import { useContact, useDeals } from "../api/hooks";
import { DeleteDialog } from "../components/DeleteDialog";
import { Mail, Plus } from "../components/icons";
import { DealMiniList, RecordActions } from "../components/record";
import { TimelinePanel } from "../components/TimelinePanel";
import { ErrorBox, Loading, Panel, StatusBadge } from "../components/ui";
import { ContactForm } from "../forms/ContactForm";
import { DealForm } from "../forms/DealForm";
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
  if (isNotFound(contact.error) || !Number.isFinite(id)) return <NotFound what="contact" />;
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
          <RecordActions onEdit={() => setEditing(true)} onDelete={() => setDeleting(true)} />
        </div>
        <dl className="facts">
          <div className="fact">
            <dt>Job title</dt>
            <dd>{c.job_title ?? "—"}</dd>
          </div>
          <div className="fact">
            <dt>Organization</dt>
            <dd>
              {c.organization_id ? (
                <Link to={`/organizations/${c.organization_id}`}>{c.organization_name}</Link>
              ) : (
                "No organization"
              )}
            </dd>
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
          <DealMiniList
            deals={deals.data?.items}
            empty={`${c.first_name} isn't the main contact on any deals.`}
            testId="contact-deals"
          />
        </Panel>
        <TimelinePanel kind="contacts" id={c.id} name={c.name} />
      </div>

      {editing ? <ContactForm open contact={c} onClose={() => setEditing(false)} /> : null}
      {addingDeal ? (
        <DealForm open organizationId={c.organization_id} contactId={c.id} onClose={() => setAddingDeal(false)} />
      ) : null}
      <DeleteDialog
        kind="contacts"
        id={deleting ? c.id : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate("/contacts")}
      />
    </>
  );
}
