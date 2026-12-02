import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { useSaveOrganization } from "../api/hooks";
import { INDUSTRIES, type Organization } from "../api/types";
import { FormDialog, useRequestClose } from "../components/Dialog";
import { Field, WEB_RE, applyServerError, blank } from "./common";

export const organizationSchema = z.object({
  name: z.string().trim().min(1, "Enter the organization's name.").max(200, "Use 200 characters or fewer."),
  website: z
    .string()
    .trim()
    .max(500, "Use 500 characters or fewer.")
    .refine((v) => v === "" || WEB_RE.test(v), "Enter a web address starting with http:// or https://."),
  industry: z.string(),
  notes: z.string().max(5000, "Use 5,000 characters or fewer."),
});
type Values = z.infer<typeof organizationSchema>;
const FIELDS = ["name", "website", "industry", "notes"] as const;

export function OrganizationForm({
  open,
  organization,
  onClose,
  onSaved,
}: {
  open: boolean;
  organization?: Organization | null;
  onClose: () => void;
  onSaved?: (o: Organization) => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(organizationSchema),
    defaultValues: {
      name: organization?.name ?? "",
      website: organization?.website ?? "",
      industry: organization?.industry ?? "",
      notes: organization?.notes ?? "",
    },
  });
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={organization ? "Edit organization" : "Add organization"}
      dirty={form.formState.isDirty}
    >
      <OrganizationFields form={form} organization={organization} onClose={onClose} onSaved={onSaved} />
    </FormDialog>
  );
}

function OrganizationFields({
  form,
  organization,
  onClose,
  onSaved,
}: {
  form: ReturnType<typeof useForm<Values>>;
  organization?: Organization | null;
  onClose: () => void;
  onSaved?: (o: Organization) => void;
}) {
  const save = useSaveOrganization();
  const requestClose = useRequestClose();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState } = form;
  const e = formState.errors;

  const submit = handleSubmit((v) => {
    setFormError(null);
    save.mutate(
      {
        id: organization?.id,
        data: { name: v.name.trim(), website: blank(v.website), industry: (blank(v.industry) as never) ?? null, notes: blank(v.notes) },
      },
      {
        onSuccess: (saved) => {
          toast.success(organization ? "Organization saved" : "Organization added");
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
        <Field label="Name" htmlFor="org-name" required error={e.name?.message} wide>
          <input id="org-name" autoFocus {...register("name")} aria-invalid={!!e.name} />
        </Field>
        <Field label="Website" htmlFor="org-website" error={e.website?.message}>
          <input id="org-website" placeholder="https://" {...register("website")} aria-invalid={!!e.website} />
        </Field>
        <Field label="Industry" htmlFor="org-industry" error={e.industry?.message}>
          <select id="org-industry" {...register("industry")}>
            <option value="">Not set</option>
            {INDUSTRIES.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes" htmlFor="org-notes" error={e.notes?.message} wide>
          <textarea id="org-notes" {...register("notes")} />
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
          {save.isPending ? "Saving…" : organization ? "Save organization" : "Add organization"}
        </button>
      </div>
    </form>
  );
}
