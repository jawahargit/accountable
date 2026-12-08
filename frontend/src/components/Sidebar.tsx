import { NavLink } from "react-router-dom";

import { useSummary } from "../api/hooks";
import { money } from "../lib/format";
import { ContactsIcon, DashboardIcon, DealsIcon, OrganizationsIcon, PipelineIcon } from "./icons";

const SECTIONS = [
  { to: "/", label: "Dashboard", Icon: DashboardIcon, end: true },
  { to: "/pipeline", label: "Pipeline", Icon: PipelineIcon },
  { to: "/deals", label: "Deals", Icon: DealsIcon },
  { to: "/contacts", label: "Contacts", Icon: ContactsIcon },
  { to: "/organizations", label: "Organizations", Icon: OrganizationsIcon },
];

export function Sidebar() {
  const summary = useSummary();
  return (
    <div className="side-wrap">
      <aside className="side" aria-label="Main">
        <div className="wordmark" data-testid="wordmark">
          Accountable<span>.</span>
        </div>
        <nav className="nav">
          {SECTIONS.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? "active" : undefined)}>
              <Icon size={18} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="side-foot" data-testid="sidebar-expected">
          Expected revenue, open deals
          <b>{summary.data ? money(summary.data.open_expected_cents) : " "}</b>
        </div>
      </aside>
    </div>
  );
}
