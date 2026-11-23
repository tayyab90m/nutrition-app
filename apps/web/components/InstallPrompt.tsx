"use client";

import { useEffect, useState } from "react";
import { Button } from "./ui";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "nutrifree-install-dismissed";

export function InstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<"apple" | "android">();
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const browser = navigator as Navigator & { standalone?: boolean };
    if (browser.standalone || window.matchMedia("(display-mode: standalone)").matches) return;

    try {
      setDismissed(localStorage.getItem(DISMISSED_KEY) === "1");
    } catch {
      // Install help also works when storage is unavailable.
    }

    if (/iPhone|iPad|iPod/.test(browser.userAgent) ||
      (browser.platform === "MacIntel" && browser.maxTouchPoints > 1)) {
      setPlatform("apple");
    } else if (/Android/.test(browser.userAgent)) {
      setPlatform("android");
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!event && !platform)) return null;
  const showBanner = !dismissed && (event || platform === "apple");

  const close = () => {
    setDismissed(true);
    setShowInstructions(false);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Nothing to do; it simply shows again next time.
    }
  };

  async function install() {
    if (!event) {
      setShowInstructions((shown) => !shown);
      return;
    }
    setEvent(null);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
    } catch {
      setShowInstructions(true);
    }
  }

  const instructions = showInstructions ? (
    <p className="basis-full text-sm text-ink-soft">
      {platform === "apple"
        ? "In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown."
        : "In Chrome, open the three-dot menu. Tap Install app, or Install and create shortcut, then Install. Some versions say Add to Home screen."}
    </p>
  ) : null;

  if (!showBanner) {
    return (
      <div className="mt-6 space-y-2">
        <Button type="button" variant="secondary" onClick={install}>
          {event ? "Install NutriFree" : "How to install"}
        </Button>
        {instructions}
      </div>
    );
  }

  return (
    // Clears the bottom bar on phones; on desktop there is no bar to clear.
    <div className="fixed inset-x-0 bottom-20 z-50 px-4 lg:bottom-6">
      <div className="rise mx-auto flex w-full max-w-screen-sm flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-lg">
        <div className="flex-1 text-sm">
          <p className="font-semibold">Keep NutriFree on your home screen</p>
          <p className="text-ink-soft">Works offline. No app store, no cost.</p>
        </div>
        <Button type="button" onClick={install}>
          {event ? "Install" : "How to install"}
        </Button>
        <button
          type="button"
          onClick={close}
          aria-label="Not now"
          className="rounded-xl px-2 py-2 text-sm text-ink-faint"
        >
          ✕
        </button>
        {instructions}
      </div>
    </div>
  );
}
