"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "nutrifree-install-dismissed";

/**
 * "Install from the browser, no app-store tax" is a selling point, so the
 * prompt is offered early — but only once, and never in the middle of a step.
 */
export function InstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      // Private mode or blocked storage: just show it this once.
    }
    if (dismissed) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!visible || !event) return null;

  const close = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Nothing to do; it simply shows again next time.
    }
  };

  return (
    // Clears the bottom bar on phones; on desktop there is no bar to clear.
    <div className="fixed inset-x-0 bottom-20 z-50 px-4 lg:bottom-6">
      <div className="rise mx-auto flex w-full max-w-screen-sm items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-lg">
        <div className="flex-1 text-sm">
          <p className="font-semibold">Keep NutriFree on your home screen</p>
          <p className="text-ink-soft">Works offline. No app store, no cost.</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await event.prompt();
            await event.userChoice;
            close();
          }}
          className="rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-brand-ink"
        >
          Install
        </button>
        <button
          type="button"
          onClick={close}
          aria-label="Not now"
          className="rounded-xl px-2 py-2 text-sm text-ink-faint"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
