"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { accountStateOf, stopSavingAccountOnDevice, todayIso, useHydrated, useStore } from "@/lib/store";
import {
  AccountError, enrollEmail, requestRecoveryEmail, restoreSession, syncRequest, verifyRecoveryLink,
  type AccountUser, type CloudState,
} from "@/lib/account-api";
import { derive } from "@/lib/derive";
import { buildDraft } from "@/lib/onboarding";
import { Button, Card } from "./ui";

const ACCOUNT_KEY = "nutrifree-sync";
const PLAN_NOT_FOUND = "No saved plan was found for this email in this browser.";
const EMAIL_TIP = "Use your email to recover your meal plan and progress on another device.";
type SyncMarker = { userId: string; revision: number; pending: boolean };
type SyncStatus = "checking" | "ready" | "saving" | "saved" | "offline" | "conflict";

function readMarker(): SyncMarker | null {
  try {
    const value = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? "null") as SyncMarker | null;
    return value && typeof value.userId === "string" && Number.isInteger(value.revision) ? value : null;
  } catch {
    return null;
  }
}

function writeMarker(marker: SyncMarker) {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(marker));
}

type EmailSettings = {
  user?: AccountUser;
  status: SyncStatus;
  busy: boolean;
  message: string;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  loadSaved: () => void;
  restorePlan: (email: string) => Promise<"restored" | "sent">;
  redeemRecovery: (token: string) => Promise<void>;
};

const EmailContext = createContext<EmailSettings | null>(null);

export function useEmailSettings() {
  const settings = useContext(EmailContext);
  if (!settings) throw new Error("Email settings require AccountSync");
  return settings;
}

function LoadingScreen() {
  return (
    <section aria-label="Loading your NutriFree data" aria-busy="true" className="space-y-4" role="status">
      <span className="sr-only">Loading your NutriFree data…</span>
      <div aria-hidden="true" className="h-32 rounded-[1.75rem] border border-border bg-surface motion-safe:animate-pulse" />
      <div aria-hidden="true" className="grid gap-4 md:grid-cols-2">
        <div className="h-48 rounded-[1.375rem] border border-border bg-surface motion-safe:animate-pulse" />
        <div className="h-48 rounded-[1.375rem] border border-border bg-surface motion-safe:animate-pulse" />
      </div>
    </section>
  );
}

export function AccountSync({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();

  const path = usePathname();
  const [user, setUser] = useState<AccountUser>();
  const [status, setStatus] = useState<SyncStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const marker = useRef<SyncMarker | null>(null);
  const connected = useRef(false);
  const suppressChanges = useRef(false);
  const pending = useRef(false);
  const verifiedSession = useRef(false);
  const databaseOnly = useRef(false);
  const flush = useRef<(() => void) | undefined>(undefined);

  function remember(marker: SyncMarker) {
    if (databaseOnly.current) return;
    if (verifiedSession.current && !marker.pending) {
      databaseOnly.current = true;
      stopSavingAccountOnDevice();
      localStorage.removeItem(ACCOUNT_KEY);
      return;
    }
    writeMarker(marker);
  }

  async function connect(account: AccountUser, importLocal: boolean, discardLocal = false, requireSaved = false) {
    connected.current = false;
    const remote = await syncRequest<CloudState>("/sync");
    if (remote.userId !== account.id) throw new Error("The signed-in account changed. Sign in again.");
    if (requireSaved && !remote.state) throw new AccountError(404, PLAN_NOT_FOUND);
    const previous = readMarker();
    setUser(account);
    verifiedSession.current = account.emailVerified;

    if (!discardLocal && previous?.userId === account.id && previous.pending && previous.revision !== remote.revision) {
      setStatus("conflict");
      return;
    }

    const keepLocal = !discardLocal &&
      ((previous?.userId === account.id && (previous.pending || !remote.state)) ||
        (importLocal && !previous && !remote.state));
    suppressChanges.current = true;
    try {
      if (!keepLocal) {
        if (remote.state) useStore.setState(accountStateOf(remote.state));
        else useStore.getState().resetOnboarding();
      }
    } finally {
      suppressChanges.current = false;
    }
    marker.current = { userId: account.id, revision: remote.revision, pending: keepLocal };
    remember(marker.current);
    pending.current = keepLocal;
    connected.current = true;
    setStatus(keepLocal ? "saving" : "saved");
    flush.current?.();
  }

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const restore = () => {
      if (connected.current || window.location.pathname === "/recover") return;
      void restoreSession().then(async (account) => {
        if (cancelled) return;
        if (!account.email) {
          setStatus("ready");
          return;
        }
        await connect(account, false);
      }).catch((error: unknown) => {
        if (cancelled) return;
        setStatus(error instanceof AccountError && error.status === 401 ? "ready" : "offline");
      });
    };
    restore();
    window.addEventListener("online", restore);
    return () => {
      cancelled = true;
      window.removeEventListener("online", restore);
    };
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    let saving = false;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    async function save() {
      const current = marker.current;
      if (!connected.current || !current || saving || !pending.current) return;
      saving = true;
      pending.current = false;
      setStatus("saving");
      try {
        const state = accountStateOf(useStore.getState());
        const date = todayIso();
        const plan = derive(buildDraft(state.answers, state.region), {
          date,
          seed: state.seed,
          dayNonce: state.dayNonce,
          tier: state.tier,
          excludedRecipeIds: state.excludedRecipeIds,
          recentBySlot: state.recentBySlot,
          logs: state.logs.filter((log) => log.date === date),
        }).day;
        const result = await syncRequest<{ revision: number }>("/sync", "PUT", {
          ...current,
          state: { ...state, currentPlan: plan ? { date, meals: plan.meals, currency: plan.currency } : null },
        });
        if (stopped || marker.current?.userId !== current.userId) return;
        marker.current = { ...current, revision: result.revision, pending: pending.current };
        remember(marker.current);
        setStatus(pending.current ? "saving" : "saved");
      } catch (error) {
        if (stopped) return;
        pending.current = true;
        if (error instanceof AccountError && error.status === 409) {
          connected.current = false;
          setStatus("conflict");
        } else if (error instanceof AccountError && error.status === 401) {
          connected.current = false;
          setUser(undefined);
          setStatus("ready");
          setMessage("This browser session expired. Your changes are still saved on this device.");
        } else {
          setStatus("offline");
          timer = setTimeout(() => { void save(); }, 10_000);
          return;
        }
      } finally {
        saving = false;
      }
      if (pending.current && connected.current) schedule();
    }

    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => { void save(); }, 400);
    }
    flush.current = schedule;
    const unsubscribe = useStore.subscribe((next, previous) => {
      if (suppressChanges.current || JSON.stringify(accountStateOf(next)) === JSON.stringify(accountStateOf(previous))) return;
      pending.current = true;
      const current = marker.current ?? readMarker();
      if (current) remember({ ...current, pending: true });
      schedule();
    });
    window.addEventListener("online", schedule);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("online", schedule);
      flush.current = undefined;
    };
  }, [hydrated]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "checking") return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const account = await enrollEmail(String(form.get("email")).trim());
      if (!readMarker()) {
        writeMarker({ userId: account.id, revision: 0, pending: true });
      }
      await connect(account, true);
    } catch (error) {
      setMessage(error instanceof AccountError ? error.message : "Couldn’t connect. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function restorePlan(email: string): Promise<"restored" | "sent"> {
    const normalized = email.trim().toLowerCase();
    try {
      const account = await restoreSession();
      if (account.email?.toLowerCase() === normalized) {
        await connect(account, false, false, true);
        return "restored";
      }
    } catch (error) {
      if (!(error instanceof AccountError) || error.status !== 401) throw error;
    }
    await requestRecoveryEmail(normalized);
    return "sent";
  }

  async function redeemRecovery(token: string) {
    // Use the verified session on this device without relying on an existing
    // browser storage marker or a claim about who owns an email address.
    const account = await verifyRecoveryLink(token);
    await connect(account, false);
  }

  const settings = {
    user, status, busy, message, submit, restorePlan, redeemRecovery,
    loadSaved: () => {
      if (user) void connect(user, false, true).catch(() => setMessage("Couldn’t load the saved copy."));
    },
  };
  const personalPage = path === "/" || path === "/me" || path === "/meals" || path === "/progress" || path === "/scan";
  if (personalPage && (!hydrated || status === "checking")) return <LoadingScreen />;

  return <EmailContext.Provider value={settings}>{children}</EmailContext.Provider>;
}

export function EmailForm() {
  const { submit, busy, message } = useEmailSettings();
  return (
    <>
      <form onSubmit={submit} className="grid grid-cols-1 items-end gap-x-3 gap-y-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" autoComplete="email" required maxLength={254}
            aria-describedby="account-email-tip" className="mt-1 block w-full rounded-xl border border-border bg-surface-2 p-3" />
        </label>
        <p id="account-email-tip" className="row-start-2 text-sm leading-relaxed text-ink-soft sm:col-span-2">{EMAIL_TIP}</p>
        <Button type="submit" disabled={busy} className="justify-self-start sm:col-start-2 sm:row-start-1">
          {busy ? "Saving…" : "Save email"}
        </Button>
      </form>
      {message ? <p className="mt-2 text-sm" role="alert">{message}</p> : null}
    </>
  );
}

export function EmailSettingsCard() {
  const { user, status, loadSaved } = useEmailSettings();
  return (
    <Card className="space-y-3 border-brand-border/80 sm:px-6">
      <h2 className="font-display text-lg font-semibold">{user ? "Email backup" : "Back up your progress"}</h2>
      {user ? (
        <div className="space-y-1">
          <p className="break-all text-sm font-semibold">{user.email}</p>
          <p className="text-sm text-ink-soft" role="status">
            {status === "saved" ? "Synced to your account."
              : status === "conflict" ? "The server has a newer copy. Your changes are still on this device."
                : status === "offline" ? "Changes are waiting to sync. Keep this tab open until you’re back online."
                  : "Syncing your data…"}
          </p>
          {status === "conflict" ? (
            <Button variant="secondary" onClick={loadSaved}>Discard local changes and load saved copy</Button>
          ) : null}
        </div>
      ) : <EmailForm />}
    </Card>
  );
}
