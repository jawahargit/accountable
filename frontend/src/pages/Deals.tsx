import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useDeals } from "../api/hooks";
import type { Deal } from "../api/types";
import { DataTable, type Col } from "../components/DataTable";
import { DeleteDialog } from "../components/DeleteDialog";
import { Pencil, Plus, TrashIcon } from "../components/icons";
import { SearchBox } from "../components/SearchBox";
import { LateBadge, PageHeader, StageBadge } from "../components/ui";
import { DealForm } from "../forms/DealForm";
import { money, shortDate } from "../lib/format";
import { STAGES } from "../lib/stages";
import { useTableState } from "../lib/useTableState";

export function Deals() {
  const t = useTableState("close_date", "asc", ["stage"]);
  const list = useDeals(t.apiParams);
  const navigate = useNavigate();
  const [form, setForm] = useState<{ deal: Deal | null } | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const columns = useMemo<Col<Deal>[]>(
    () => [
      { id: "name", header: "Name", sortKey: "name", cell: (d) => <span className="strong">{d.name}</span> },
      {
        id: "organization",
        header: "Organization",
        sortKey: "organization",
        cell: (d) => (
          <Link to={`/organizations/${d.organization_id}`} onClick={(e) => e.stopPropagation()}>
            {d.organization_name}
          </Link>
        ),
      },
      {
        id: "main_contact",
        header: "Main contact",
        sortKey: "main_contact",
        cell: (d) =>
          d.main_contact_id ? (
            <Link to={`/contacts/${d.main_contact_id}`} onClick={(e) => e.stopPropagation()}>
              {d.main_contact_name}
            </Link>
          ) : (
            <span className="muted">—</span>
          ),
      },
      { id: "stage", header: "Stage", sortKey: "stage", cell: (d) => <StageBadge stage={d.stage} /> },
      {
        id: "value",
        header: "Value",
        sortKey: "value",
        align: "right",
        className: () => "money",
        cell: (d) => money(d.value_cents),
      },
      {
        id: "probability",
        header: "Probability",
        sortKey: "probability",
        align: "right",
        className: () => "money",
        cell: (d) => `${d.probability}%`,
      },
      {
        id: "expected",
        header: "Expected revenue",
        sortKey: "expected",
        align: "right",
        className: () => "money",
        cell: (d) => money(d.expected_cents),
      },
      {
        id: "close_date",
        header: "Close date",
        sortKey: "close_date",
        className: (d) => (d.late ? "date late-date" : "date"),
        cell: (d) => (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }} data-late={d.late || undefined}>
            {shortDate(d.close_date)}
            {d.late ? <LateBadge /> : null}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <PageHeader
        title="Deals"
        subtitle="Every potential sale, with its stage, value and close date."
        actions={
          <button type="button" className="btn primary" onClick={() => setForm({ deal: null })}>
            <Plus size={16} aria-hidden="true" />
            Add deal
          </button>
        }
      />
      <div className="table-tools">
        <SearchBox value={t.q} onSearch={t.setSearch} placeholder="Search deals" />
        <div className="segmented" role="group" aria-label="Filter by stage">
          {[{ key: "", name: "All" }, ...STAGES].map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={t.filters.stage === s.key}
              onClick={() => t.setFilter("stage", s.key)}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>
      <DataTable
        label="Deals"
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
        emptyText="No deals yet. Add a deal to start your pipeline."
        onRowClick={(d) => navigate(`/deals/${d.id}`)}
        rowActions={(d) => (
          <>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${d.name}`}
              onClick={() => setForm({ deal: d })}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`Delete ${d.name}`}
              onClick={() => setDeleting(d.id)}
            >
              <TrashIcon size={15} />
            </button>
          </>
        )}
      />
      {form ? <DealForm open deal={form.deal} onClose={() => setForm(null)} /> : null}
      <DeleteDialog kind="deals" id={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
