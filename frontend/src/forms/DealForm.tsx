import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { ApiError } from "../api/client";
import { useOrganizationContacts, useOrganizationOptions, useSaveDeal } from "../api/hooks";
import type { Deal, DealInput } from "../api/types";
import { FormDialog, useRequestClose } from "../components/Dialog";
import { fromCents, isoDate, toCents } from "../lib/format";
import { STAGES, STAGE_BY_KEY, isOpen, type Stage } from "../lib/stages";
import { Field, applyServerError } from "./common";

export const dealSchema = z.object({
  name: z.string().trim().min(1, "Enter a name for the deal.").max(200, "Use 200 characters or fewer."),
  organization_id: z.string().min(1, "Choose the organization this deal is with."),
  main_contact_id: z.string(),
  stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]),
  value: z
    .string()
    .trim()
    .min(1, "Enter the deal's value in dollars.")
    .refine((v) => /^\$?\d{1,3}(,?\d{3})*(\.\d{1,2})?$|^\$?\d+(\.\d{1,2})?$/.test(v), "Enter an amount in dollars, such as 48500 or 48,500.50.")
    .refine((v) => toCents(v) <= 10_000_000_000_00, "That amount is too large."),
  probability: z
    .string()
    .trim()
    .min(1, "Enter a probability from 0 to 100.")
    .refine((v) => /^\d{1,3}$/.test(v) && Number(v) <= 100, "Enter a whole number from 0 to 100."),
  close_date: z.string().min(1, "Choose the expected close date."),
}).refine((v) => isOpen(v.stage) || v.close_date <= isoDate(new Date()), {
  path: ["close_date"],
  message: "A Won or Lost deal's close date is the day it closed, so it can't be in the future.",
});
type Values = z.infer<typeof dealSchema>;
const FIELDS = ["name", "organization_id", "main_contact_id", "stage", "probability", "close_date"] as const;

/** The default close date: a month ahead for an open deal, today for one that's already Won or Lost. */
function defaultCloseDate(stage: Stage): string {
  return isOpen(stage) ? inAMonth() : isoDate(new Date());
}

function inAMonth(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return isoDate(d);
}

export function DealForm({
  open,
  deal,
  stage = "new",
  organizationId,
  contactId,
  onClose,
  onSaved,
}: {
  open: boolean;
  deal?: Deal | null;
  stage?: Stage;
  organizationId?: number | null;
  contactId?: number | null;
  onClose: () => void;
  onSaved?: (d: Deal) => void;
}) {
  const startStage = deal?.stage ?? stage;
  const form = useForm<Values>({
    resolver: zodResolver(dealSchema),
    defaultValues: {
      name: deal?.name ?? "",
      organization_id: String(deal?.organization_id ?? organizationId ?? ""),
      main_contact_id: String(deal?.main_contact_id ?? contactId ?? ""),
      stage: startStage,
      value: deal ? fromCents(deal.value_cents) : "",
      probability: String(deal?.probability ?? STAGE_BY_KEY[startStage].probability),
      close_date: deal?.close_date ?? defaultCloseDate(startStage),
    },
  });
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={deal ? "Edit deal" : `Add deal${!deal && stage !== "new" ? ` in ${STAGE_BY_KEY[stage].name}` : ""}`}
      dirty={form.formState.isDirty}
    >
      <DealFields form={form} deal={deal} onClose={onClose} onSaved={onSaved} />
    </FormDialog>
  );
}

function DealFields({
  form,
  deal,
  onClose,
  onSaved,
}: {
  form: ReturnType<typeof useForm<Values>>;
  deal?: Deal | null;
  onClose: () => void;
  onSaved?: (d: Deal) => void;
}) {
  const save = useSaveDeal();
  const orgs = useOrganizationOptions();
  const requestClose = useRequestClose();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, setValue, watch, formState } = form;
  const e = formState.errors;
  const orgId = watch("organization_id");
  const stage = watch("stage") as Stage;
  const contacts = useOrganizationContacts(orgId ? Number(orgId) : null);
  const closed = deal ? !isOpen(deal.stage) : false;

  // The choices arrive after the form opens: put the chosen ones back once they're there.
  const { getValues } = form;
  useEffect(() => {
    if (orgs.data) setValue("organization_id", getValues("organization_id"));
  }, [orgs.data, getValues, setValue]);
  useEffect(() => {
    if (contacts.data) setValue("main_contact_id", getValues("main_contact_id"));
  }, [contacts.data, getValues, setValue]);

  const orgField = register("organization_id");
  const stageField = register("stage");

  const submit = handleSubmit((v) => {
    setFormError(null);
    const data: Partial<DealInput> = {
      name: v.name.trim(),
      organization_id: Number(v.organization_id),
      main_contact_id: v.main_contact_id ? Number(v.main_contact_id) : null,
      value_cents: toCents(v.value),
      close_date: v.close_date,
    };
    if (!closed) {
      data.stage = v.stage as Stage;
      if (isOpen(v.stage as Stage) && v.probability !== undefined && v.probability !== "") {
        data.probability = Number(v.probability);
      }
    }
    save.mutate(
      { id: deal?.id, data },
      {
        onSuccess: (saved) => {
          toast.success(deal ? "Deal saved" : "Deal added");
          onClose();
          onSaved?.(saved);
        },
        onError: (err) => {
          // The server calls the value field value_cents; it belongs under Value here.
          if (err instanceof ApiError && err.field === "value_cents") {
            setError("value", { type: "server", message: err.errors[0]?.message ?? err.message });
            return;
          }
          setFormError(applyServerError(err, setError, FIELDS));
        },
      },
    );
  });

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <Field label="Name" htmlFor="d-name" required error={e.name?.message} wide>
          <input id="d-name" autoFocus {...register("name")} aria-invalid={!!e.name} />
        </Field>
        <Field label="Organization" htmlFor="d-org" required error={e.organization_id?.message}>
          <select
            id="d-org"
            {...orgField}
            onChange={(ev) => {
              orgField.onChange(ev);
              // The main contact must belong to the organization (concern 6), so changing it clears the contact.
              setValue("main_contact_id", "", { shouldDirty: true });
            }}
            aria-invalid={!!e.organization_id}
          >
            <option value="">Choose an organization</option>
            {orgs.data?.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Main contact"
          htmlFor="d-contact"
          error={e.main_contact_id?.message}
          hint={orgId ? undefined : "Choose the organization first."}
        >
          <select id="d-contact" {...register("main_contact_id")} disabled={!orgId}>
            <option value="">No main contact</option>
            {contacts.data?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Stage" htmlFor="d-stage" required error={e.stage?.message} hint={closed ? "Won and Lost are final." : undefined}>
          <select
            id="d-stage"
            {...stageField}
            disabled={closed}
            onChange={(ev) => {
              // Read the old stage before the change is recorded.
              const prevStage = getValues("stage") as Stage;
              const untouchedDate = getValues("close_date") === defaultCloseDate(prevStage);
              stageField.onChange(ev);
              const next = ev.target.value as Stage;
              // A deal takes its stage's usual probability.
              setValue("probability", String(STAGE_BY_KEY[next].probability), { shouldDirty: true });
              // A new deal's untouched close date follows the stage: today once it's Won or Lost.
              if (!deal && untouchedDate) setValue("close_date", defaultCloseDate(next));
            }}
          >
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Value, US dollars" htmlFor="d-value" required error={e.value?.message}>
          <input id="d-value" inputMode="decimal" placeholder="48,500" {...register("value")} aria-invalid={!!e.value} />
        </Field>
        <Field
          label="Probability of close, %"
          htmlFor="d-prob"
          required
          error={e.probability?.message}
          hint={closed ? undefined : `Usual for ${STAGE_BY_KEY[stage]?.name ?? "this stage"}: ${STAGE_BY_KEY[stage]?.probability ?? 0}%`}
        >
          <input id="d-prob" inputMode="numeric" {...register("probability")} disabled={closed || !isOpen(stage)} aria-invalid={!!e.probability} />
        </Field>
        <Field label={isOpen(stage) ? "Expected close date" : "Close date"} htmlFor="d-close" required error={e.close_date?.message}>
          <input id="d-close" type="date" {...register("close_date")} aria-invalid={!!e.close_date} />
        </Field>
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
          {save.isPending ? "Saving…" : deal ? "Save deal" : "Add deal"}
        </button>
      </div>
    </form>
  );
}
