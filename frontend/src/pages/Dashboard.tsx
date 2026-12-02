import { useState } from "react";

import { useDashboard } from "../api/hooks";
import { ActivityForm } from "../components/ActivityForm";
import { NotebookPen, Plus } from "../components/icons";
import { ErrorBox, Loading, Panel } from "../components/ui";
import { DealForm } from "../forms/DealForm";
import { DealsWonChart } from "./dashboard/DealsWonChart";
import { FigureTiles } from "./dashboard/FigureTiles";
import { FollowUps } from "./dashboard/FollowUps";
import { Funnel } from "./dashboard/Funnel";
import { Greeting } from "./dashboard/Greeting";
import { RecentActivity } from "./dashboard/RecentActivity";
import { RevenueChart } from "./dashboard/RevenueChart";
import "./dashboard/dashboard.css";

export function Dashboard() {
  const dashboard = useDashboard();
  const [addingDeal, setAddingDeal] = useState(false);
  const [logging, setLogging] = useState(false);
  const now = new Date();
  const d = dashboard.data;

  return (
    <>
      <div className="page-head">
        <Greeting now={now} overdue={d?.overdue_count ?? 0} late={d?.late_deals ?? 0} />
        <div className="actions">
          <button type="button" className="btn secondary" onClick={() => setLogging(true)}>
            <NotebookPen size={16} aria-hidden="true" />
            Log activity
          </button>
          <button type="button" className="btn primary" onClick={() => setAddingDeal(true)}>
            <Plus size={16} aria-hidden="true" />
            Add deal
          </button>
        </div>
      </div>

      {dashboard.isLoading ? <Loading label="Loading the dashboard" /> : null}
      {dashboard.error ? <ErrorBox error={dashboard.error} /> : null}
      {d ? (
        <>
          <FigureTiles data={d} />
          <section className="grid2">
            <Panel title="Revenue won by month" aside={<small>Last 12 months</small>}>
              <RevenueChart months={d.months} />
            </Panel>
            <Panel title="Pipeline funnel" aside={<small>Open deals by stage</small>}>
              <Funnel bands={d.funnel} />
              <div className="legend" data-testid="funnel-legend">
                <span>
                  Won, 12 months<b>{d.deals_won}</b>
                </span>
                <span>
                  Lost, 12 months<b>{d.deals_lost}</b>
                </span>
                <span>
                  Late<b>{d.late_deals}</b>
                </span>
              </div>
            </Panel>
          </section>
          <section className="grid3">
            <Panel title="Deals won by month" aside={<small>Last 12 months</small>}>
              <DealsWonChart months={d.months} />
            </Panel>
            <Panel
              title="Follow-ups"
              aside={<small data-testid="overdue-count">{d.overdue_count} overdue</small>}
              data-testid="follow-ups"
            >
              <FollowUps items={d.follow_ups} today={now} />
            </Panel>
            <Panel title="Recent activity" data-testid="recent-activity">
              <RecentActivity items={d.recent} now={now} />
            </Panel>
          </section>
        </>
      ) : null}
      {addingDeal ? <DealForm open onClose={() => setAddingDeal(false)} /> : null}
      {logging ? <ActivityForm open onClose={() => setLogging(false)} /> : null}
    </>
  );
}
