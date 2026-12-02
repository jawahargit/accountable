import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { useOrganizationOptions, useSaveContact } from "../api/hooks";
import type { Contact, ContactStatus } from "../api/types";
import { FormDialog, useRequestClose } from "../components/Dialog";
import { EMAIL_RE, Field, applyServerError, blank } from "./common";

export const contactSchema = z.object({
  first_name: z.string().trim().min(1, "Enter a first name.").max(100, "Use 100 characters or fewer."),
  last_name: z.string().trim().max(100, "Use 100 characters or fewer."),
  email: z
    .string()
    .trim()
    .max(254, "Use 254 characters or fewer.")
    .refine((v) => v === "" || EMAIL_RE.test(v), "Enter a valid email address, such as jane@example.com."),
  phone: z.string().trim().max(50, "Use 50 characters or fewer."),
  job_title: z.string().trim().max(200, "Use 200 characters or fewer."),
  organization_id: z.string(),
  status: z.enum(["lead", "qualified", "customer"]),
});
type Values = z.infer<typeof contactSchema>;
const FIELDS = ["first_name", "last_name", "email", "phone", "job_title", "organization_id", "status"] as const;

export function ContactForm({
  open,
  contact,
  organizationId,
  onClose,
  onSaved,
}: {
  open: boolean;
  contact?: Contact | null;
  organizationId?: number | null;
  onClose: () => void;
  onSaved?: (c: Contact) => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      first_name: contact?.first_name ?? "",
      last_name: contact?.last_name ?? "",
      email: contact?.email ?? "",
      phone: contact?.phone ?? "",
      job_title: contact?.job_title ?? "",
      organization_id: String(contact?.organization_id ?? organizationId ?? ""),
      status: contact?.status ?? "lead",
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} title={contact ? "Edit contact" : "Add contact"} dirty={form.formState.isDirty}>
      <ContactFields form={form} contact={contact} onClose={onClose} onSaved={onSaved} />
    </FormDialog>
  );
}

function ContactFields({
  form,
  contact,
  onClose,
  onSaved,
}: {
  form: ReturnType<typeof useForm<Values>>;
  contact?: Contact | null;
  onClose: () => void;
  onSaved?: (c: Contact) => void;
}) {
  const save = useSaveContact();
  const orgs = useOrganizationOptions();
  const requestClose = useRequestClose();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState, getValues, setValue } = form;
  const e = formState.errors;

  // The choices arrive after the form opens: put the chosen organization back once they're there.
  useEffect(() => {
    if (orgs.data) setValue("organization_id", getValues("organization_id"));
  }, [orgs.data, getValues, setValue]);

  const submit = handleSubmit((v) => {
    setFormError(null);
    save.mutate(
      {
        id: contact?.id,
        data: {
          first_name: v.first_name.trim(),
          last_name: blank(v.last_name),
          email: blank(v.email),
          phone: blank(v.phone),
          job_title: blank(v.job_title),
          organization_id: v.organization_id ? Number(v.organization_id) : null,
          status: v.status as ContactStatus,
        },
      },
      {
        onSuccess: (saved) => {
          toast.success(contact ? "Contact saved" : "Contact added");
          onClose();
          onSaved?.(saved);
        },
        onError: (err) => setFormError(applyServerError(err, setError, FIELDS)),
      },
    );
  });

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <Field label="First name" htmlFor="c-first" required error={e.first_name?.message}>
          <input id="c-first" autoFocus {...register("first_name")} aria-invalid={!!e.first_name} />
        </Field>
        <Field label="Last name" htmlFor="c-last" error={e.last_name?.message}>
          <input id="c-last" {...register("last_name")} />
        </Field>
        <Field label="Email" htmlFor="c-email" error={e.email?.message}>
          <input id="c-email" type="email" {...register("email")} aria-invalid={!!e.email} />
        </Field>
        <Field label="Phone" htmlFor="c-phone" error={e.phone?.message}>
          <input id="c-phone" type="tel" {...register("phone")} />
        </Field>
        <Field label="Job title" htmlFor="c-title" error={e.job_title?.message}>
          <input id="c-title" {...register("job_title")} />
        </Field>
        <Field label="Status" htmlFor="c-status" required error={e.status?.message}>
          <select id="c-status" {...register("status")}>
            <option value="lead">Lead</option>
            <option value="qualified">Qualified</option>
            <option value="customer">Customer</option>
          </select>
        </Field>
        <Field label="Organization" htmlFor="c-org" error={e.organization_id?.message} wide hint="Leave empty for a freelancer or an early lead.">
          <select id="c-org" {...register("organization_id")}>
            <option value="">No organization</option>
            {orgs.data?.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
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
          {save.isPending ? "Saving…" : contact ? "Save contact" : "Add contact"}
        </button>
      </div>
    </form>
  );
}
