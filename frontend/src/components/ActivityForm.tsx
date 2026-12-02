// Log or edit an activity on a contact or a deal, with an optional follow-up date.
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { useRecordOptions, useSaveActivity } from "../api/hooks";
import type { Activity, ActivityType } from "../api/types";
import { Field, applyServerError, blank } from "../forms/common";
import { isoDateTime, parseDateTime } from "../lib/format";
import { FormDialog, useRequestClose } from "./Dialog";

export const activitySchema = z.object({
  type: z.enum(["note", "call", "email", "meeting"]),
  description: z.string().trim().min(1, "Describe what happened or needs to happen.").max(5000, "Use 5,000 characters or fewer."),
  occurred_at: z.string().min(1, "Enter when it happened."),
  follow_up_date: z.string(),
  done: z.boolean(),
  relates_to: z.string(),
});
type Values = z.infer<typeof activitySchema>;
// Logging from the dashboard: the form also asks what the activity is about.
const pickSchema = activitySchema.refine((v) => v.relates_to !== "", {
  path: ["relates_to"],
  message: "Choose the deal or contact this is about.",
});
const FIELDS = ["type", "description", "occurred_at", "follow_up_date", "done"] as const;
type Target = { contact_id: number } | { deal_id: number };

/** "deal:12" or "contact:7" from the Relates to picker. */
function parseTarget(value: string): Target | null {
  const [kind, id] = value.split(":");
  if (!id) return null;
  return kind === "deal" ? { deal_id: Number(id) } : { contact_id: Number(id) };
}

export const TYPE_LABEL: Record<ActivityType, string> = { note: "Note", call: "Call", email: "Email", meeting: "Meeting" };

export function ActivityForm({
  open,
  target,
  activity,
  targetName,
  onClose,
}: {
  open: boolean;
  target?: Target;
  activity?: Activity | null;
  targetName?: string;
  onClose: () => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(!target && !activity ? pickSchema : activitySchema),
    defaultValues: {
      type: (activity?.type as ActivityType) ?? "note",
      description: activity?.description ?? "",
      occurred_at: activity ? isoDateTime(parseDateTime(activity.occurred_at)) : isoDateTime(new Date()),
      follow_up_date: activity?.follow_up_date ?? "",
      done: activity?.done ?? false,
      relates_to: "",
    },
  });
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={activity ? "Edit activity" : targetName ? `Log activity for ${targetName}` : "Log activity"}
      dirty={form.formState.isDirty}
    >
      <ActivityFields form={form} target={target} activity={activity} onClose={onClose} />
    </FormDialog>
  );
}

function ActivityFields({
  form,
  target,
  activity,
  onClose,
}: {
  form: ReturnType<typeof useForm<Values>>;
  target?: Target;
  activity?: Activity | null;
  onClose: () => void;
}) {
  const save = useSaveActivity();
  const pick = !target && !activity;
  const options = useRecordOptions(pick);
  const requestClose = useRequestClose();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState, watch } = form;
  const e = formState.errors;
  const followUp = watch("follow_up_date");

  const submit = handleSubmit((v) => {
    setFormError(null);
    const chosen = target ?? parseTarget(v.relates_to);
    if (!activity && !chosen) {
      setError("relates_to", { type: "required", message: "Choose the deal or contact this is about." });
      return;
    }
    const data = {
      type: v.type,
      description: v.description.trim(),
      occurred_at: v.occurred_at.length === 16 ? `${v.occurred_at}:00` : v.occurred_at,
      follow_up_date: blank(v.follow_up_date),
      ...(activity ? { done: v.follow_up_date ? v.done : false } : chosen),
    };
    save.mutate(
      { id: activity?.id, data },
      {
        onSuccess: () => {
          toast.success(activity ? "Activity saved" : "Activity logged");
          onClose();
        },
        onError: (err) => setFormError(applyServerError(err, setError, FIELDS)),
      },
    );
  });

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        {pick ? (
          <Field label="Relates to" htmlFor="a-target" required error={e.relates_to?.message} wide>
            <select id="a-target" {...register("relates_to")} aria-invalid={!!e.relates_to}>
              <option value="">Choose a deal or contact</option>
              <optgroup label="Open deals">
                {options.deals.map((d) => (
                  <option key={`d${d.id}`} value={`deal:${d.id}`}>
                    {d.name} · {d.organization_name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Contacts">
                {options.contacts.map((c) => (
                  <option key={`c${c.id}`} value={`contact:${c.id}`}>
                    {c.name}
                    {c.organization_name ? ` · ${c.organization_name}` : ""}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
        ) : null}
        <Field label="Type" htmlFor="a-type" required error={e.type?.message}>
          <select id="a-type" {...register("type")}>
            {(Object.keys(TYPE_LABEL) as ActivityType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="When" htmlFor="a-when" required error={e.occurred_at?.message}>
          <input id="a-when" type="datetime-local" {...register("occurred_at")} aria-invalid={!!e.occurred_at} />
        </Field>
        <Field label="Description" htmlFor="a-desc" required error={e.description?.message} wide>
          <textarea id="a-desc" autoFocus {...register("description")} aria-invalid={!!e.description} />
        </Field>
        <Field label="Follow-up date" htmlFor="a-follow" error={e.follow_up_date?.message} hint="Shows on the dashboard until it's marked done.">
          <input id="a-follow" type="date" {...register("follow_up_date")} />
        </Field>
        {activity && followUp ? (
          <div className="field" style={{ alignSelf: "center" }}>
            <label className="check" htmlFor="a-done">
              <input id="a-done" type="checkbox" className="done-box" {...register("done")} />
              Done
            </label>
          </div>
        ) : null}
      </div>
      {formError ? (
        <div className="form-error" role="alert" style={{ marginTop: 16 }}>
          {formError}
        </div>
      ) : null}
      <div className="dialog-foot">
        <button type="button" className="btn secondary" onClick={requestClose}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : activity ? "Save activity" : "Log activity"}
        </button>
      </div>
    </form>
  );
}
