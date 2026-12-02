import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DataTable, type Col } from "./DataTable";
import { SearchBox } from "./SearchBox";

type Row = { id: number; name: string };
const cols: Col<Row>[] = [
  { id: "name", header: "Name", sortKey: "name", cell: (r) => r.name },
  { id: "plain", header: "Plain", cell: () => "x" },
];
const rows = Array.from({ length: 25 }, (_, i) => ({ id: i + 26, name: `Row ${i + 26}` }));

function table(over: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  const props = {
    label: "Things",
    columns: cols,
    rows,
    total: 312,
    page: 2,
    pageSize: 25,
    sort: "name",
    order: "asc" as const,
    onSort: vi.fn(),
    onPage: vi.fn(),
    emptyText: "Nothing yet.",
    ...over,
  };
  render(<DataTable {...props} />);
  return props;
}

describe("DataTable", () => {
  it("clicking a heading sorts and shows the arrow", async () => {
    const p = table();
    const heading = screen.getByRole("columnheader", { name: /Name/ });
    expect(heading).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByLabelText("sorted ascending")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Name/ }));
    expect(p.onSort).toHaveBeenCalledWith("name");
    expect(screen.queryByRole("button", { name: "Plain" })).toBeNull(); // not sortable
  });

  it("shows the reverse arrow when sorted descending", () => {
    table({ order: "desc" });
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
  });

  it("shows paging controls and the range", async () => {
    const p = table();
    expect(screen.getByTestId("showing")).toHaveTextContent("Showing 26-50 of 312");
    expect(screen.getAllByTestId("row")).toHaveLength(25);
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(p.onPage).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(p.onPage).toHaveBeenCalledWith(1);
  });

  it("disables previous on the first page and next on the last", () => {
    table({ page: 1, total: 20, rows: rows.slice(0, 20) });
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("says when a search finds nothing and offers to clear it", async () => {
    const onClearSearch = vi.fn();
    table({ rows: [], total: 0, search: "zzz", onClearSearch });
    expect(screen.getByText("Nothing matches “zzz”.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onClearSearch).toHaveBeenCalled();
  });

  it("opens a row when clicked, but not when its buttons are", async () => {
    const onRowClick = vi.fn();
    const onEdit = vi.fn();
    table({ onRowClick, rowActions: (r) => <button onClick={() => onEdit(r.id)}>Edit {r.name}</button> });
    await userEvent.click(screen.getByText("Row 26"));
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    await userEvent.click(screen.getByRole("button", { name: "Edit Row 27" }));
    expect(onEdit).toHaveBeenCalledWith(27);
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });
});

describe("SearchBox", () => {
  it("waits for a pause before searching", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<SearchBox value="" onSearch={onSearch} placeholder="Search things" />);
    const input = screen.getByRole("searchbox", { name: "Search things" });
    fireEvent.change(input, { target: { value: "ac" } });
    act(() => vi.advanceTimersByTime(100));
    fireEvent.change(input, { target: { value: "acme" } });
    act(() => vi.advanceTimersByTime(200));
    expect(onSearch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(150));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("acme");
    vi.useRealTimers();
  });
});
