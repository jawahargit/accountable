import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useContacts } from "../api/hooks";
import type { Contact } from "../api/types";
import { DataTable, type Col } from "../components/DataTable";
import { DeleteDialog } from "../components/DeleteDialog";
import { Pencil, Plus, TrashIcon } from "../components/icons";
import { SearchBox } from "../components/SearchBox";
import { PageHeader, StatusBadge } from "../components/ui";
import { ContactForm } from "../forms/ContactForm";
import { useTableState } from "../lib/useTableState";

const FILTERS = [
  { value: "", label: "All" },
  { value: "lead", label: "Lead" },
  { value: "qualified", label: "Qualified" },
  { value: "customer", label: "Customer" },
];

export function Contacts() {
  const t = useTableState("name", "asc", ["status"]);
  const list = useContacts(t.apiParams);
  const navigate = useNavigate();
  const [form, setForm] = useState<{ contact: Contact | null } | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const columns = useMemo<Col<Contact>[]>(
    () => [
      { id: "name", header: "Name", sortKey: "name", cell: (c) => <span className="strong">{c.name}</span> },
      {
        id: "organization",
        header: "Organization",
        sortKey: "organization",
        cell: (c) =>
          c.organization_id ? (
            <Link to={`/organizations/${c.organization_id}`} onClick={(e) => e.stopPropagation()}>
              {c.organization_name}
            </Link>
          ) : (
            <span className="muted">—</span>
          ),
      },
      {
        id: "job_title",
        header: "Job title",
        sortKey: "job_title",
        cell: (c) => c.job_title ?? <span className="muted">—</span>,
      },
      { id: "email", header: "Email", sortKey: "email", cell: (c) => c.email ?? <span className="muted">—</span> },
      { id: "phone", header: "Phone", sortKey: "phone", cell: (c) => c.phone ?? <span className="muted">—</span> },
      { id: "status", header: "Status", sortKey: "status", cell: (c) => <StatusBadge status={c.status} /> },
    ],
    [],
  );

  return (
    <>
      <PageHeader
        title="Contacts"
        subtitle="The people you deal with: leads, qualified contacts and customers."
        actions={
          <button type="button" className="btn primary" onClick={() => setForm({ contact: null })}>
            <Plus size={16} aria-hidden="true" />
            Add contact
          </button>
        }
      />
      <div className="table-tools">
        <SearchBox value={t.q} onSearch={t.setSearch} placeholder="Search contacts" />
        <div className="segmented" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={t.filters.status === f.value}
              onClick={() => t.setFilter("status", f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <DataTable
        label="Contacts"
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={t.page}
        pageSize={25}
        sort={t.sort}
        order={t.order}
        onSort={t.toggleSort}
        onPage={t.setPage}
        loading={list.isLoading}
        error={list.error}
        search={t.q}
        onClearSearch={() => t.setSearch("")}
        emptyText={
          t.filters.status ? "No contacts with this status." : "No contacts yet. Add a lead or a customer to start."
        }
        onRowClick={(c) => navigate(`/contacts/${c.id}`)}
        rowActions={(c) => (
          <>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${c.name}`}
              onClick={() => setForm({ contact: c })}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`Delete ${c.name}`}
              onClick={() => setDeleting(c.id)}
            >
              <TrashIcon size={15} />
            </button>
          </>
        )}
      />
      {form ? <ContactForm open contact={form.contact} onClose={() => setForm(null)} /> : null}
      <DeleteDialog kind="contacts" id={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
