// Shared form pieces: a labelled field with its error, the footer, and server errors placed under the right field.
import type { ReactNode } from "react";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiError } from "../api/client";
import { useRequestClose } from "../components/Dialog";

export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  wide,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`field ${wide ? "wide" : ""}`} data-invalid={error ? "true" : undefined}>
      <label htmlFor={htmlFor}>
        {label}
        {required ? (
          <span className="req" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <span className="field-error" id={`${htmlFor}-error`} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

/** The end of a form in a FormDialog: the form's own error, then Cancel and the submit button. */
export function FormFooter({
  error,
  pending,
  submitLabel,
}: {
  error: string | null;
  pending: boolean;
  submitLabel: string;
}) {
  const requestClose = useRequestClose();
  return (
    <>
      {error ? (
        <div className="form-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </div>
      ) : null}
      <div className="dialog-foot">
        <button type="button" className="btn secondary" onClick={requestClose}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </>
  );
}

/** Puts a server error under its field when the form has one, otherwise returns it for the form's own message. */
export function applyServerError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
): string | null {
  if (error instanceof ApiError) {
    const list = error.errors.length ? error.errors : [{ field: error.field, message: error.message }];
    let placed = false;
    for (const e of list) {
      if (e.field && fields.includes(e.field)) {
        setError(e.field as Path<T>, { type: "server", message: e.message });
        placed = true;
      }
    }
    return placed ? null : error.message;
  }
  return error instanceof Error ? error.message : "That didn't work. Please try again.";
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const WEB_RE = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
export const blank = (v: string) => (v.trim() === "" ? null : v.trim());
