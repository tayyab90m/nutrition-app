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
  const [appleDevice, setAppleDevice] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const browser = navigator as Navigator & { standalone?: boolean };
    if (browser.standalone || window.matchMedia("(display-mode: standalone)").matches) return;

    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      // Private mode or blocked storage: just show it this once.
    }
    if (dismissed) return;

    setAppleDevice(/iPhone|iPad|iPod/.test(browser.userAgent) ||
      (browser.platform === "MacIntel" && browser.maxTouchPoints > 1));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!event && !appleDevice) return null;

  const close = () => {
    setEvent(null);
    setAppleDevice(false);
    setShowInstructions(false);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Nothing to do; it simply shows again next time.
    }
  };

  return (
    // Clears the bottom bar on phones; on desktop there is no bar to clear.
    <div className="fixed inset-x-0 bottom-20 z-50 px-4 lg:bottom-6">
      <div className="rise mx-auto flex w-full max-w-screen-sm flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-lg">
        <div className="flex-1 text-sm">
          <p className="font-semibold">Keep NutriFree on your home screen</p>
          <p className="text-ink-soft">Works offline. No app store, no cost.</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (!event) {
              setShowInstructions((shown) => !shown);
              return;
            }
            try {
              await event.prompt();
              await event.userChoice;
            } finally {
              close();
            }
          }}
          className="rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-brand-ink"
        >
          {event ? "Install" : "How to install"}
        </button>
        <button
          type="button"
          onClick={close}
          aria-label="Not now"
          className="rounded-xl px-2 py-2 text-sm text-ink-faint"
        >
          ✕
        </button>
        {showInstructions ? (
          <p className="basis-full text-sm text-ink-soft">
            In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown.
            Add NutriFree, then launch it from your Home Screen.
          </p>
        ) : null}
      </div>
    </div>
  );
}
