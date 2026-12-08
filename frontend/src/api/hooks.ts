// TanStack Query hooks for every endpoint, and the cache updates after each change.
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { api, query } from "./client";
import type {
  Activity,
  ActivityInput,
  Contact,
  ContactInput,
  Dashboard,
  Deal,
  DealInput,
  DeleteImpact,
  ListParams,
  MoveInput,
  Organization,
  OrganizationInput,
  Page,
  Pipeline,
  PipelineColumn,
  Summary,
} from "./types";
import { isOpen } from "../lib/stages";

export type Kind = "organizations" | "contacts" | "deals";

export const keys = {
  list: (kind: Kind, params: ListParams) => [kind, "list", params] as const,
  one: (kind: Kind, id: number) => [kind, "one", id] as const,
  timeline: (kind: "contacts" | "deals", id: number) => [kind, "timeline", id] as const,
  impact: (kind: Kind, id: number) => [kind, "impact", id] as const,
  pipeline: ["pipeline"] as const,
  summary: ["summary"] as const,
  dashboard: ["dashboard"] as const,
};

/** After any change, everything that might show it is refreshed. One person, one computer: this stays cheap. */
export function refreshAll(qc: QueryClient) {
  return qc.invalidateQueries({ predicate: (q) => !(q.queryKey[1] === "impact") });
}

// Reads

export function useList<T>(kind: Kind, params: ListParams, enabled = true) {
  return useQuery({
    queryKey: keys.list(kind, params),
    queryFn: () => api.get<Page<T>>(`/api/${kind}${query(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export const useOrganizations = (p: ListParams, enabled = true) => useList<Organization>("organizations", p, enabled);
export const useContacts = (p: ListParams, enabled = true) => useList<Contact>("contacts", p, enabled);
export const useDeals = (p: ListParams, enabled = true) => useList<Deal>("deals", p, enabled);

function useOne<T>(kind: Kind, id: number) {
  return useQuery({
    queryKey: keys.one(kind, id),
    queryFn: () => api.get<T>(`/api/${kind}/${id}`),
    enabled: Number.isFinite(id),
    retry: (count, error) => (error as { status?: number }).status !== 404 && count < 2,
  });
}

export const useOrganization = (id: number) => useOne<Organization>("organizations", id);
export const useContact = (id: number) => useOne<Contact>("contacts", id);
export const useDeal = (id: number) => useOne<Deal>("deals", id);

export function useTimeline(kind: "contacts" | "deals", id: number) {
  return useQuery({
    queryKey: keys.timeline(kind, id),
    queryFn: () => api.get<Activity[]>(`/api/${kind}/${id}/timeline`),
    enabled: Number.isFinite(id),
  });
}

export function useDeleteImpact(kind: Kind, id: number | null) {
  return useQuery({
    queryKey: keys.impact(kind, id ?? -1),
    queryFn: () => api.get<DeleteImpact>(`/api/${kind}/${id}/delete-impact`),
    enabled: id !== null,
    staleTime: 0,
    gcTime: 0,
  });
}

export const usePipeline = () =>
  useQuery({ queryKey: keys.pipeline, queryFn: () => api.get<Pipeline>("/api/pipeline") });

export const useSummary = () => useQuery({ queryKey: keys.summary, queryFn: () => api.get<Summary>("/api/summary") });

export const useDashboard = () =>
  useQuery({
    queryKey: keys.dashboard,
    queryFn: () => api.get<Dashboard>("/api/dashboard"),
    refetchOnMount: "always",
  });

// Writes

function useWrite<TVars, TResult>(
  fn: (vars: TVars) => Promise<TResult>,
  after?: (qc: QueryClient, vars: TVars) => void,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (_data, vars) => {
      after?.(qc, vars);
      await refreshAll(qc);
    },
  });
}

export const useSaveOrganization = () =>
  useWrite(({ id, data }: { id?: number; data: OrganizationInput }) =>
    id ? api.patch<Organization>(`/api/organizations/${id}`, data) : api.post<Organization>("/api/organizations", data),
  );

export const useSaveContact = () =>
  useWrite(({ id, data }: { id?: number; data: Partial<ContactInput> }) =>
    id ? api.patch<Contact>(`/api/contacts/${id}`, data) : api.post<Contact>("/api/contacts", data),
  );

export const useSaveDeal = () =>
  useWrite(({ id, data }: { id?: number; data: Partial<DealInput> }) =>
    id ? api.patch<Deal>(`/api/deals/${id}`, data) : api.post<Deal>("/api/deals", data),
  );

export const useDelete = (kind: Kind) =>
  useWrite(
    (id: number) => api.delete(`/api/${kind}/${id}`),
    (qc, id) => {
      // The record is gone: drop its cached page rather than asking the server for it again.
      qc.removeQueries({ queryKey: keys.one(kind, id) });
      if (kind !== "organizations") qc.removeQueries({ queryKey: keys.timeline(kind, id) });
    },
  );

export const useSaveActivity = () =>
  useWrite(({ id, data }: { id?: number; data: Partial<ActivityInput> }) =>
    id ? api.patch<Activity>(`/api/activities/${id}`, data) : api.post<Activity>("/api/activities", data),
  );

export const useDeleteActivity = () => useWrite((id: number) => api.delete(`/api/activities/${id}`));

/** Marks a follow-up done (or not done), removing it from the dashboard list straight away. */
export function useMarkDone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) => api.patch<Activity>(`/api/activities/${id}`, { done }),
    onMutate: async ({ id, done }) => {
      await qc.cancelQueries({ queryKey: keys.dashboard });
      const before = qc.getQueryData<Dashboard>(keys.dashboard);
      // Tick the box on any open timeline straight away; the server's answer follows.
      const timelines = qc.getQueriesData<Activity[]>({ predicate: (q) => q.queryKey[1] === "timeline" });
      for (const [key, entries] of timelines) {
        if (entries)
          qc.setQueryData<Activity[]>(
            key,
            entries.map((a) => (a.id === id ? { ...a, done, follow_up_state: done ? null : a.follow_up_state } : a)),
          );
      }
      if (before && done) {
        const gone = before.follow_ups.find((f) => f.id === id);
        qc.setQueryData<Dashboard>(keys.dashboard, {
          ...before,
          follow_ups: before.follow_ups.filter((f) => f.id !== id),
          overdue_count: before.overdue_count - (gone?.follow_up_state === "overdue" ? 1 : 0),
          upcoming_count: before.upcoming_count - (gone?.follow_up_state === "upcoming" ? 1 : 0),
        });
      }
      return { before, timelines };
    },
    onError: (_e, _v, context) => {
      if (context?.before) qc.setQueryData(keys.dashboard, context.before);
      for (const [key, entries] of context?.timelines ?? []) qc.setQueryData(key, entries);
    },
    onSettled: () => refreshAll(qc),
  });
}

/** The board's figures recomputed from its cards, so they change the moment a card lands. */
export function withFigures(
  columns: PipelineColumn[],
): Pick<Pipeline, "columns" | "open_deals" | "open_value_cents" | "open_expected_cents"> {
  const cols = columns.map((c) => ({
    ...c,
    count: c.cards.length,
    total_cents: c.cards.reduce((t, d) => t + d.value_cents, 0),
    expected_cents: c.cards.reduce((t, d) => t + d.expected_cents, 0),
  }));
  const open = cols.filter((c) => isOpen(c.stage));
  return {
    columns: cols,
    open_deals: open.reduce((t, c) => t + c.count, 0),
    open_value_cents: open.reduce((t, c) => t + c.total_cents, 0),
    open_expected_cents: open.reduce((t, c) => t + c.expected_cents, 0),
  };
}

/** A move on the board: the cache updates first, the server confirms, and a failure puts the card back. */
export function useMoveDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, move }: { id: number; move: MoveInput; next: Pipeline }) =>
      api.post<Deal>(`/api/deals/${id}/move`, move),
    onMutate: async ({ next }) => {
      await qc.cancelQueries({ queryKey: keys.pipeline });
      const before = qc.getQueryData<Pipeline>(keys.pipeline);
      qc.setQueryData<Pipeline>(keys.pipeline, next);
      const summary = qc.getQueryData<Summary>(keys.summary);
      if (summary) {
        qc.setQueryData<Summary>(keys.summary, {
          open_deals: next.open_deals,
          open_value_cents: next.open_value_cents,
          open_expected_cents: next.open_expected_cents,
        });
      }
      return { before, summary };
    },
    onError: (_e, _v, context) => {
      if (context?.before) qc.setQueryData(keys.pipeline, context.before);
      if (context?.summary) qc.setQueryData(keys.summary, context.summary);
    },
    onSettled: () => refreshAll(qc),
  });
}

export const useOrganizationOptions = () =>
  useQuery({
    queryKey: ["organizations", "options"],
    queryFn: () => api.get<{ id: number; name: string }[]>("/api/organizations/options"),
  });

/** The contacts of one organization, for the deal form's main contact picker. */
export const useOrganizationContacts = (orgId: number | null) =>
  useQuery({
    queryKey: ["contacts", "list", { organization_id: orgId, page_size: 100, sort: "name" }],
    queryFn: () =>
      api.get<Page<Contact>>(`/api/contacts${query({ organization_id: orgId, page_size: 100, sort: "name" })}`),
    enabled: orgId !== null,
  });

export interface RecordOption {
  id: number;
  name: string;
  organization_name: string | null;
}

export const useRecordOptions = (enabled: boolean) => {
  const contacts = useQuery({
    queryKey: ["contacts", "options"],
    queryFn: () => api.get<RecordOption[]>("/api/contacts/options"),
    enabled,
  });
  const deals = useQuery({
    queryKey: ["deals", "options"],
    queryFn: () => api.get<RecordOption[]>("/api/deals/options"),
    enabled,
  });
  return { contacts: contacts.data ?? [], deals: deals.data ?? [] };
};
