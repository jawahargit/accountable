// Types matching the backend's schemas.
import type { Stage } from "../lib/stages";

export type { Stage };
export type ContactStatus = "lead" | "qualified" | "customer";
export type ActivityType = "note" | "call" | "email" | "meeting";
export type EntryType = ActivityType | "stage_change";

export const INDUSTRIES = [
  "Software",
  "Manufacturing",
  "Retail",
  "Healthcare",
  "Financial services",
  "Professional services",
  "Education",
  "Logistics",
  "Hospitality",
  "Construction",
  "Other",
] as const;
export type Industry = (typeof INDUSTRIES)[number];

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ListParams {
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  page_size?: number;
  [filter: string]: string | number | undefined;
}

export interface Organization {
  id: number;
  name: string;
  website: string | null;
  industry: Industry | null;
  notes: string | null;
  contact_count: number;
  deal_count: number;
  open_deal_count: number;
  open_value_cents: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizationInput {
  name: string;
  website: string | null;
  industry: Industry | null;
  notes: string | null;
}

export interface Contact {
  id: number;
  first_name: string;
  last_name: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  organization_name: string | null;
  status: ContactStatus;
  created_at: string;
  updated_at: string;
}

export interface ContactInput {
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  status: ContactStatus;
}

export interface Deal {
  id: number;
  name: string;
  organization_id: number;
  organization_name: string;
  main_contact_id: number | null;
  main_contact_name: string | null;
  stage: Stage;
  value_cents: number;
  probability: number;
  expected_cents: number;
  close_date: string;
  late: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface DealInput {
  name: string;
  organization_id: number;
  main_contact_id: number | null;
  stage: Stage;
  value_cents: number;
  probability: number;
  close_date: string;
}

export interface Activity {
  id: number;
  type: EntryType;
  contact_id: number | null;
  contact_name: string | null;
  deal_id: number | null;
  deal_name: string | null;
  organization_name: string | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  done: boolean;
  follow_up_state: "overdue" | "upcoming" | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityInput {
  type: ActivityType;
  contact_id?: number | null;
  deal_id?: number | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  done?: boolean;
}

export interface DeleteImpact {
  name: string;
  blocked: boolean;
  message: string;
  counts: Record<string, number>;
}

export interface PipelineColumn {
  stage: Stage;
  name: string;
  count: number;
  total_cents: number;
  expected_cents: number;
  cards: Deal[];
}

export interface Pipeline {
  columns: PipelineColumn[];
  open_deals: number;
  open_value_cents: number;
  open_expected_cents: number;
  closed_since: string;
}

export interface Summary {
  open_deals: number;
  open_value_cents: number;
  open_expected_cents: number;
}

export interface MonthFigure {
  month: string;
  revenue_cents: number;
  deals_won: number;
  current: boolean;
}

export interface FunnelBand {
  stage: Stage;
  name: string;
  count: number;
  value_cents: number;
  expected_cents: number;
}

export interface Dashboard {
  today: string;
  revenue_won_cents: number;
  deals_won: number;
  deals_lost: number;
  win_rate: number;
  open_deals: number;
  open_value_cents: number;
  open_expected_cents: number;
  late_deals: number;
  overdue_count: number;
  upcoming_count: number;
  months: MonthFigure[];
  funnel: FunnelBand[];
  follow_ups: Activity[];
  recent: Activity[];
}

export interface MoveInput {
  stage: Stage;
  above_id: number | null;
  below_id: number | null;
}
