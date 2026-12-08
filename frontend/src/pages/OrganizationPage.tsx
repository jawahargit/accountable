import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { isNotFound } from "../api/client";
import { useContacts, useDeals, useOrganization } from "../api/hooks";
import type { Organization } from "../api/types";
import { DeleteDialog } from "../components/DeleteDialog";
import { Plus } from "../components/icons";
import { DealMiniList, RecordActions } from "../components/record";
import { EmptyState, ErrorBox, Loading, Panel, StatusBadge } from "../components/ui";
import { ContactForm } from "../forms/ContactForm";
import { DealForm } from "../forms/DealForm";
import { OrganizationForm } from "../forms/OrganizationForm";
import { money } from "../lib/format";
import { NotFound } from "./NotFound";
import { WebsiteLink } from "./Organizations";

/** The organization's contacts, with a button to add one. */
function ContactsPanel({ organization: o, onAdd }: { organization: Organization; onAdd: () => void }) {
  const contacts = useContacts({ organization_id: o.id, page_size: 100, sort: "name" });
  return (
    <Panel
      title={`Contacts (${contacts.data?.total ?? o.contact_count})`}
      aside={
        <button type="button" className="btn secondary small" onClick={onAdd}>
          <Plus size={15} aria-hidden="true" /> Add contact
        </button>
      }
    >
      <div className="mini-list" data-testid="org-contacts">
        {contacts.data?.items.length === 0 ? <EmptyState>No contacts at {o.name} yet.</EmptyState> : null}
        {contacts.data?.items.map((c) => (
          <Link key={c.id} to={`/contacts/${c.id}`} className="mini-row">
            <div>
              <div className="t">{c.name}</div>
              <div className="r">{c.job_title ?? "No job title"}</div>
            </div>
            <StatusBadge status={c.status} />
          </Link>
        ))}
      </div>
    </Panel>
  );
}

function OrganizationFacts({ organization: o }: { organization: Organization }) {
  return (
    <>
      <dl className="facts">
        <div className="fact">
          <dt>Industry</dt>
          <dd>{o.industry ?? "—"}</dd>
        </div>
        <div className="fact">
          <dt>Website</dt>
          <dd>
            <WebsiteLink url={o.website} />
          </dd>
        </div>
        <div className="fact">
          <dt>Open deals</dt>
          <dd className="mono">{o.open_deal_count}</dd>
        </div>
        <div className="fact">
          <dt>Open pipeline value</dt>
          <dd className="mono">{money(o.open_value_cents)}</dd>
        </div>
      </dl>
      {o.notes ? <p className="notes">{o.notes}</p> : null}
    </>
  );
}

export function OrganizationPage() {
  const id = Number(useParams().id);
  const org = useOrganization(id);
  const deals = useDeals({ organization_id: id, page_size: 100, sort: "close_date" }, Number.isFinite(id));
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState<"contact" | "deal" | null>(null);

  if (org.isLoading) return <Loading />;
  if (isNotFound(org.error) || !Number.isFinite(id)) return <NotFound what="organization" />;
  if (org.error || !org.data) return <ErrorBox error={org.error} />;
  const o = org.data;

  return (
    <>
      <Panel className="record-head-panel" style={{ marginBottom: 20 }}>
        <div className="record-head" style={{ marginBottom: 0 }}>
          <div>
            <Link to="/organizations" className="crumb muted" style={{ fontSize: 12, fontWeight: 500 }}>
              Organizations
            </Link>
            <h1>{o.name}</h1>
          </div>
          <RecordActions onEdit={() => setEditing(true)} onDelete={() => setDeleting(true)} />
        </div>
        <OrganizationFacts organization={o} />
      </Panel>

      <div className="two-col">
        <ContactsPanel organization={o} onAdd={() => setAdding("contact")} />
        <Panel
          title={`Deals (${deals.data?.total ?? o.deal_count})`}
          aside={
            <button type="button" className="btn secondary small" onClick={() => setAdding("deal")}>
              <Plus size={15} aria-hidden="true" /> Add deal
            </button>
          }
        >
          <DealMiniList deals={deals.data?.items} empty={`No deals with ${o.name} yet.`} testId="org-deals" />
        </Panel>
      </div>

      {editing ? <OrganizationForm open organization={o} onClose={() => setEditing(false)} /> : null}
      {adding === "contact" ? <ContactForm open organizationId={o.id} onClose={() => setAdding(null)} /> : null}
      {adding === "deal" ? <DealForm open organizationId={o.id} onClose={() => setAdding(null)} /> : null}
      <DeleteDialog
        kind="organizations"
        id={deleting ? o.id : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate("/organizations")}
      />
    </>
  );
}
