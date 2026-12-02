import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { useContacts, useDeals, useOrganization } from "../api/hooks";
import { DeleteDialog } from "../components/DeleteDialog";
import { Pencil, Plus, TrashIcon } from "../components/icons";
import { EmptyState, ErrorBox, LateBadge, Loading, Panel, StageBadge, StatusBadge } from "../components/ui";
import { ContactForm } from "../forms/ContactForm";
import { DealForm } from "../forms/DealForm";
import { OrganizationForm } from "../forms/OrganizationForm";
import { money, shortDate } from "../lib/format";
import { NotFound } from "./NotFound";
import { WebsiteLink } from "./Organizations";

export function OrganizationPage() {
  const id = Number(useParams().id);
  const org = useOrganization(id);
  const contacts = useContacts({ organization_id: id, page_size: 100, sort: "name" }, Number.isFinite(id));
  const deals = useDeals({ organization_id: id, page_size: 100, sort: "close_date" }, Number.isFinite(id));
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState<"contact" | "deal" | null>(null);

  if (org.isLoading) return <Loading />;
  if ((org.error as { status?: number } | null)?.status === 404 || !Number.isFinite(id)) return <NotFound what="organization" />;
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
      </Panel>

      <div className="two-col">
        <Panel
          title={`Contacts (${contacts.data?.total ?? o.contact_count})`}
          aside={
            <button type="button" className="btn secondary small" onClick={() => setAdding("contact")}>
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
        <Panel
          title={`Deals (${deals.data?.total ?? o.deal_count})`}
          aside={
            <button type="button" className="btn secondary small" onClick={() => setAdding("deal")}>
              <Plus size={15} aria-hidden="true" /> Add deal
            </button>
          }
        >
          <div className="mini-list" data-testid="org-deals">
            {deals.data?.items.length === 0 ? <EmptyState>No deals with {o.name} yet.</EmptyState> : null}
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
