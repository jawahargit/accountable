// Search, sort, page and filters for a table, kept in the address so back, refresh and links work.
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

export function useTableState(defaultSort: string, defaultOrder: "asc" | "desc" = "asc", filters: string[] = []) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const sort = params.get("sort") ?? defaultSort;
  const order = (params.get("order") as "asc" | "desc" | null) ?? (params.get("sort") ? "asc" : defaultOrder);
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const filterValues = Object.fromEntries(filters.map((f) => [f, params.get(f) ?? ""]));

  const update = useCallback(
    (changes: Record<string, string | number | null>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === null || v === "" || (k === "page" && v === 1)) next.delete(k);
            else next.set(k, String(v));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return {
    q,
    sort,
    order,
    page,
    filters: filterValues,
    setSearch: (value: string) => update({ q: value, page: 1 }),
    setPage: (n: number) => update({ page: n }),
    setFilter: (name: string, value: string) => update({ [name]: value, page: 1 }),
    toggleSort: (key: string) =>
      update(
        key === sort
          ? { sort: key, order: order === "asc" ? "desc" : "asc", page: 1 }
          : { sort: key, order: "asc", page: 1 },
      ),
    apiParams: {
      q: q || undefined,
      sort,
      order,
      page,
      page_size: 25,
      ...Object.fromEntries(Object.entries(filterValues).filter(([, v]) => v)),
    },
  };
}
