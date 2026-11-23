"use client";

import { useEffect, useRef } from "react";

export interface Explanation {
  title: string;
  body: string;
  source?: { label: string; href: string };
}

/**
 * Tap-to-explain, as a native <dialog>. The browser gives us the focus trap,
 * Escape to close and the backdrop for free — all things a div pretending to
 * be a dialog gets wrong.
 */
export function ExplainSheet({
  explanation,
  onClose,
}: {
  explanation: Explanation | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (explanation && !dialog.open) dialog.showModal();
    if (!explanation && dialog.open) dialog.close();
  }, [explanation]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === ref.current) ref.current?.close();
      }}
    >
      <div className="p-6 pb-8">
        <div
          aria-hidden
          className="mx-auto mb-5 h-1 w-10 rounded-full bg-border-strong"
        />
        <h2 className="font-display text-xl font-semibold">
          {explanation?.title}
        </h2>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
          {explanation?.body}
        </p>
        {explanation?.source ? (
          <a
            href={explanation.source.href}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block text-sm font-semibold text-brand underline underline-offset-2"
          >
            {explanation.source.label}
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="mt-6 min-h-12 w-full rounded-2xl bg-surface-2 text-[0.9375rem] font-semibold text-ink"
        >
          Got it
        </button>
      </div>
    </dialog>
  );
}
