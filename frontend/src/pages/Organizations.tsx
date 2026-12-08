import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useOrganizations } from "../api/hooks";
import type { Organization } from "../api/types";
import { DataTable, type Col } from "../components/DataTable";
import { DeleteDialog } from "../components/DeleteDialog";
import { Pencil, Plus, TrashIcon } from "../components/icons";
import { SearchBox } from "../components/SearchBox";
import { PageHeader } from "../components/ui";
import { OrganizationForm } from "../forms/OrganizationForm";
import { money } from "../lib/format";
import { displayUrl, safeUrl } from "../lib/url";
import { useTableState } from "../lib/useTableState";

export function WebsiteLink({ url }: { url: string | null }) {
  if (!url) return <span className="muted">—</span>;
  const safe = safeUrl(url);
  if (!safe) return <span>{url}</span>;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
      {displayUrl(url)}
    </a>
  );
}

export function Organizations() {
  const t = useTableState("name");
  const list = useOrganizations(t.apiParams);
  const navigate = useNavigate();
  const [form, setForm] = useState<{ org: Organization | null } | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const columns = useMemo<Col<Organization>[]>(
    () => [
      { id: "name", header: "Name", sortKey: "name", cell: (o) => <span className="strong">{o.name}</span> },
      {
        id: "industry",
        header: "Industry",
        sortKey: "industry",
        cell: (o) => o.industry ?? <span className="muted">—</span>,
      },
      { id: "website", header: "Website", sortKey: "website", cell: (o) => <WebsiteLink url={o.website} /> },
      {
        id: "contacts",
        header: "Contacts",
        sortKey: "contacts",
        align: "right",
        className: () => "money",
        cell: (o) => o.contact_count,
      },
      {
        id: "open_deals",
        header: "Open deals",
        sortKey: "open_deals",
        align: "right",
        className: () => "money",
        cell: (o) => o.open_deal_count,
      },
      {
        id: "open_value",
        header: "Open pipeline value",
        sortKey: "open_value",
        align: "right",
        className: () => "money",
        cell: (o) => money(o.open_value_cents),
      },
    ],
    [],
  );

  return (
    <>
      <PageHeader
        title="Organizations"
        subtitle="The companies you do business with."
        actions={
          <button type="button" className="btn primary" onClick={() => setForm({ org: null })}>
            <Plus size={16} aria-hidden="true" />
            Add organization
          </button>
        }
      />
      <div className="table-tools">
        <SearchBox value={t.q} onSearch={t.setSearch} placeholder="Search organizations" />
      </div>
      <DataTable
        label="Organizations"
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
        emptyText="No organizations yet. Add the companies you do business with."
        onRowClick={(o) => navigate(`/organizations/${o.id}`)}
        rowActions={(o) => (
          <>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${o.name}`}
              onClick={() => setForm({ org: o })}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`Delete ${o.name}`}
              onClick={() => setDeleting(o.id)}
            >
              <TrashIcon size={15} />
            </button>
          </>
        )}
      />
      {form ? <OrganizationForm open organization={form.org} onClose={() => setForm(null)} /> : null}
      <DeleteDialog kind="organizations" id={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
