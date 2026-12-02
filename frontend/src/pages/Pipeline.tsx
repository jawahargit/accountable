import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { usePipeline } from "../api/hooks";
import { ErrorBox, Loading, PageHeader } from "../components/ui";
import { DealForm } from "../forms/DealForm";
import { money } from "../lib/format";
import type { Stage } from "../lib/stages";
import { Board } from "./pipeline/Board";
import "./pipeline/pipeline.css";

export function Pipeline() {
  const pipeline = usePipeline();
  const navigate = useNavigate();
  const [adding, setAdding] = useState<Stage | null>(null);
  const p = pipeline.data;

  return (
    <>
      <PageHeader
        title="Pipeline"
        subtitle="Drag a card to change its stage or its place in the column."
        actions={
          p ? (
            <div className="figs">
              <div className="fig">
                <span>Open pipeline</span>
                <b data-testid="board-total">{money(p.open_value_cents)}</b>
              </div>
              <div className="fig">
                <span>Expected revenue</span>
                <b data-testid="board-expected">{money(p.open_expected_cents)}</b>
              </div>
            </div>
          ) : null
        }
      />
      {pipeline.isLoading ? <Loading label="Loading the board" /> : null}
      {pipeline.error ? <ErrorBox error={pipeline.error} /> : null}
      {p ? <Board board={p} onOpen={(d) => navigate(`/deals/${d.id}`)} onAdd={setAdding} /> : null}
      {adding ? <DealForm open stage={adding} onClose={() => setAdding(null)} /> : null}
    </>
  );
}
