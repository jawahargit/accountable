// A table on TanStack Table. Search, sort and paging happen on the server; this draws the page it's given.
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useMemo, type ReactNode } from "react";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "./icons";
import { EmptyState, ErrorBox, Loading } from "./ui";

export interface Col<T> {
  id: string;
  header: string;
  sortKey?: string;
  align?: "left" | "right";
  className?: (row: T) => string | undefined;
  cell: (row: T) => ReactNode;
}

const features = tableFeatures({});

export function DataTable<T extends { id: number }>({
  columns,
  rows,
  total,
  page,
  pageSize,
  sort,
  order,
  onSort,
  onPage,
  onRowClick,
  rowActions,
  loading,
  error,
  search,
  onClearSearch,
  emptyText,
  label,
}: {
  columns: Col<T>[];
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  sort: string;
  order: "asc" | "desc";
  onSort: (key: string) => void;
  onPage: (page: number) => void;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  loading?: boolean;
  error?: unknown;
  search?: string;
  onClearSearch?: () => void;
  emptyText: ReactNode;
  label: string;
}) {
  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return columns.map((c) => helper.display({ id: c.id, header: c.header, cell: ({ row }) => c.cell(row.original) }));
  }, [columns]);

  const table = useTable({ features, columns: tableColumns, data: rows, getRowId: (r: T) => String(r.id) });
  const byId = useMemo(() => Object.fromEntries(columns.map((c) => [c.id, c])), [columns]);

  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="panel table-panel">
      <table className="data-table" aria-label={label}>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const col = byId[header.column.id];
                const active = col.sortKey && col.sortKey === sort;
                return (
                  <th
                    key={header.id}
                    className={col.align === "right" ? "num" : undefined}
                    aria-sort={active ? (order === "asc" ? "ascending" : "descending") : undefined}
                    scope="col"
                  >
                    {col.sortKey ? (
                      <button type="button" onClick={() => onSort(col.sortKey!)}>
                        {col.header}
                        {active ? (
                          order === "asc" ? (
                            <ArrowUp size={13} aria-label="sorted ascending" />
                          ) : (
                            <ArrowDown size={13} aria-label="sorted descending" />
                          )
                        ) : null}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {rowActions ? (
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              ) : null}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} onClick={() => onRowClick?.(row.original)} data-testid="row">
              {row.getAllCells().map((cell) => {
                const col = byId[cell.column.id];
                const extra = col.className?.(row.original);
                return (
                  <td
                    key={cell.id}
                    className={[col.align === "right" ? "num" : "", extra ?? ""].join(" ").trim() || undefined}
                  >
                    {col.cell(row.original)}
                  </td>
                );
              })}
              {rowActions ? (
                <td onClick={(e) => e.stopPropagation()}>
                  <div className="row-actions">{rowActions(row.original)}</div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {error ? (
        <div style={{ padding: 20 }}>
          <ErrorBox error={error} />
        </div>
      ) : loading && rows.length === 0 ? (
        <Loading />
      ) : rows.length === 0 ? (
        search ? (
          <EmptyState
            action={
              <button type="button" className="btn secondary small" onClick={onClearSearch}>
                Clear search
              </button>
            }
          >
            Nothing matches “{search}”.
          </EmptyState>
        ) : (
          <EmptyState>{emptyText}</EmptyState>
        )
      ) : null}
      <div className="table-foot">
        <span data-testid="showing">{total === 0 ? "No results" : `Showing ${first}-${last} of ${total}`}</span>
        <div className="pager">
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <span className="mono" style={{ fontSize: 12 }}>
            {page} / {pages}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next page"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}
