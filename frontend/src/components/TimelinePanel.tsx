// The timeline panel on a contact or deal page: log, edit, mark done and delete activities.
import { useState } from "react";
import { toast } from "sonner";

import { useDeleteActivity, useMarkDone, useTimeline } from "../api/hooks";
import type { Activity } from "../api/types";
import { ActivityForm } from "./ActivityForm";
import { Dialog } from "./Dialog";
import { NotebookPen } from "./icons";
import { Timeline } from "./Timeline";
import { ErrorBox, Loading, Panel } from "./ui";

export function TimelinePanel({ kind, id, name }: { kind: "contacts" | "deals"; id: number; name: string }) {
  const timeline = useTimeline(kind, id);
  const markDone = useMarkDone();
  const remove = useDeleteActivity();
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const target = kind === "contacts" ? { contact_id: id } : { deal_id: id };

  return (
    <Panel
      title="Timeline"
      aside={
        <button type="button" className="btn secondary small" onClick={() => setLogging(true)}>
          <NotebookPen size={15} aria-hidden="true" />
          Log activity
        </button>
      }
    >
      {timeline.isLoading ? <Loading /> : null}
      {timeline.error ? <ErrorBox error={timeline.error} /> : null}
      {timeline.data ? (
        <Timeline
          entries={timeline.data}
          showDeal={kind === "contacts"}
          onEdit={setEditing}
          onDelete={setDeleting}
          onToggleDone={(a, done) =>
            markDone.mutate(
              { id: a.id, done },
              {
                onSuccess: () => toast.success(done ? "Follow-up marked done" : "Follow-up reopened"),
                onError: (e) => toast.error(e.message),
              },
            )
          }
        />
      ) : null}

      {logging ? <ActivityForm open target={target} targetName={name} onClose={() => setLogging(false)} /> : null}
      {editing ? <ActivityForm open target={target} activity={editing} onClose={() => setEditing(null)} /> : null}
      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => (o ? undefined : setDeleting(null))}
        title="Delete activity"
        narrow
      >
        <p>Delete “{deleting?.description}”? This can't be undone.</p>
        {remove.error ? (
          <div style={{ marginTop: 12 }}>
            <ErrorBox error={remove.error} />
          </div>
        ) : null}
        <div className="dialog-foot">
          <button type="button" className="btn secondary" onClick={() => setDeleting(null)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={remove.isPending}
            onClick={() =>
              deleting &&
              remove.mutate(deleting.id, {
                onSuccess: () => {
                  toast.success("Activity deleted");
                  setDeleting(null);
                },
              })
            }
          >
            Delete activity
          </button>
        </div>
      </Dialog>
    </Panel>
  );
}
