// Dialogs on Radix (focus trapping, Escape, screen reader labelling), in the brand's look.
import * as RadixDialog from "@radix-ui/react-dialog";
import { createContext, useContext, useState, type ReactNode } from "react";

import { X } from "./icons";

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  narrow = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  narrow?: boolean;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="dialog-overlay" />
        <RadixDialog.Content
          className={`dialog ${narrow ? "narrow" : ""}`}
          {...(description ? {} : { "aria-describedby": undefined })}
          onOpenAutoFocus={focusMarkedField}
        >
          <div className="dialog-head">
            <div>
              <RadixDialog.Title asChild>
                <h2>{title}</h2>
              </RadixDialog.Title>
              {description ? (
                <RadixDialog.Description asChild>
                  <p>{description}</p>
                </RadixDialog.Description>
              ) : null}
            </div>
            <RadixDialog.Close className="icon-btn" aria-label="Close dialog">
              <X size={18} />
            </RadixDialog.Close>
          </div>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/**
 * Moving focus into a dialog when it opens is part of the dialog pattern. A form marks the field to
 * start in with data-autofocus; without one, Radix focuses the first focusable element.
 */
function focusMarkedField(event: Event) {
  const field = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("[data-autofocus]");
  if (field) {
    event.preventDefault();
    field.focus();
  }
}

/**
 * A dialog for a form. Closing it with unsaved changes asks first, inside the dialog, so nothing
 * typed is lost by a stray Escape or click outside.
 */
export function FormDialog({
  open,
  onClose,
  title,
  dirty,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  dirty: boolean;
  children: ReactNode;
}) {
  const [confirming, setConfirming] = useState(false);
  const requestClose = () => {
    if (dirty) setConfirming(true);
    else onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? undefined : requestClose())} title={title}>
      {confirming ? (
        <div className="form-error" role="alertdialog" aria-label="Discard changes?" style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 10 }}>You have unsaved changes. Discard them?</div>
          <div className="actions">
            <button type="button" className="btn secondary small" onClick={() => setConfirming(false)}>
              Keep editing
            </button>
            <button
              type="button"
              className="btn danger small"
              onClick={() => {
                setConfirming(false);
                onClose();
              }}
            >
              Discard changes
            </button>
          </div>
        </div>
      ) : null}
      <FormCloseContext.Provider value={requestClose}>{children}</FormCloseContext.Provider>
    </Dialog>
  );
}

const FormCloseContext = createContext<() => void>(() => undefined);
/** The Cancel button of a form inside a FormDialog: asks first when there are unsaved changes. */
export const useRequestClose = () => useContext(FormCloseContext);
