// Asks before deleting, and says with counts what will happen to linked records (from delete-impact).
import { toast } from "sonner";

import { useDelete, useDeleteImpact, type Kind } from "../api/hooks";
import { Dialog } from "./Dialog";
import { ErrorBox, Loading } from "./ui";

const NOUN: Record<Kind, string> = { organizations: "organization", contacts: "contact", deals: "deal" };
const DONE: Record<Kind, string> = {
  organizations: "Organization deleted",
  contacts: "Contact deleted",
  deals: "Deal deleted",
};

export function DeleteDialog({
  kind,
  id,
  onClose,
  onDeleted,
}: {
  kind: Kind;
  id: number | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const impact = useDeleteImpact(kind, id);
  const remove = useDelete(kind);
  const noun = NOUN[kind];
  const data = impact.data;

  const confirm = () => {
    if (id === null) return;
    remove.mutate(id, {
      onSuccess: () => {
        toast.success(DONE[kind]);
        onClose();
        onDeleted?.();
      },
    });
  };

  return (
    <Dialog
      open={id !== null}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={data?.blocked ? `Can't delete this ${noun}` : `Delete ${noun}`}
      narrow
    >
      {impact.isLoading ? <Loading /> : null}
      {impact.error ? <ErrorBox error={impact.error} /> : null}
      {data ? (
        <p data-testid="delete-message" style={{ fontSize: 15 }}>
          {data.message}
        </p>
      ) : null}
      {remove.error ? (
        <div style={{ marginTop: 12 }}>
          <ErrorBox error={remove.error} />
        </div>
      ) : null}
      <div className="dialog-foot">
        <button type="button" className="btn secondary" onClick={onClose}>
          {data?.blocked ? "Close" : "Cancel"}
        </button>
        {data && !data.blocked ? (
          <button type="button" className="btn danger" onClick={confirm} disabled={remove.isPending}>
            {remove.isPending ? "Deleting…" : `Delete ${noun}`}
          </button>
        ) : null}
      </div>
    </Dialog>
  );
}
