"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  maxWidth = "max-w-md",
  printClean = false,
  elevated = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  maxWidth?: string;
  printClean?: boolean;
  elevated?: boolean;
  children: React.ReactNode;
}) {
  const zClass = elevated ? "z-[60]" : "z-50";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          className={`fixed inset-0 ${zClass} bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out ${
            printClean ? "print:hidden" : ""
          }`}
        />
        <Dialog.Content
          aria-describedby={description ? undefined : undefined}
          className={`fixed left-1/2 top-1/2 ${zClass} w-[calc(100%-2rem)] ${maxWidth} -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-2xl border bg-surface text-ink p-5 shadow-2xl focus:outline-none ${
            printClean
              ? "print:static print:translate-x-0 print:translate-y-0 print:w-full print:max-w-none print:max-h-none print:border-0 print:shadow-none print:bg-white print:text-black print:p-2"
              : ""
          }`}
        >
          {title ? (
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <Dialog.Title className="text-base font-semibold leading-tight">
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description className="text-xs text-muted mt-1 leading-relaxed">
                    {description}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.Close
                aria-label="Close"
                className="rounded-lg p-1 text-muted hover:text-ink hover:bg-soft transition-colors print:hidden"
              >
                <X className="w-4 h-4" />
              </Dialog.Close>
            </div>
          ) : (
            <Dialog.Title className="sr-only">Dialog</Dialog.Title>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AppSheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-lg h-full overflow-y-auto border-l bg-surface text-ink p-5 shadow-2xl flex flex-col gap-4 focus:outline-none">
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
