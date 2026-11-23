"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { accountStateOf, todayIso, useHydrated, useStore, type AccountState } from "@/lib/store";
import {
  AccountError, enrollEmail, restoreSession, syncRequest, updateLinkedEmail,
  type AccountUser, type CloudState,
} from "@/lib/account-api";
import { derive, previousMenusForDate } from "@/lib/derive";
import { buildDraft } from "@/lib/onboarding";
import { mergeAccount } from "@/lib/merge-account";
import { Button, ButtonLink, Card } from "./ui";

const ACCOUNT_KEY = "nutrifree-sync";
const EMAIL_TIP = "Attach your email to back up your meal plan and progress from this browser.";
type SyncMarker = { userId: string; revision: number; pending: boolean; baseline?: AccountState };
type SyncStatus = "checking" | "saving" | "saved" | "offline" | "conflict" | "recovery";

function readMarker(): SyncMarker | null {
  try {
    const value = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? "null") as SyncMarker | null;
    return value && typeof value.userId === "string" && Number.isInteger(value.revision) ? value : null;
  } catch {
    return null;
  }
}

function writeMarker(marker: SyncMarker) {
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(marker));
  } catch {
    const { userId, revision, pending } = marker;
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ userId, revision, pending }));
  }
}

type EmailSettings = {
  user?: AccountUser;
  linkedOnDevice: boolean;
  status: SyncStatus;
  busy: boolean;
  message: string;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  loadSaved: () => void;
  changeEmail: (email: string) => Promise<void>;
};

const EmailContext = createContext<EmailSettings | null>(null);

export function useEmailSettings() {
  const settings = useContext(EmailContext);
  if (!settings) throw new Error("Email settings require AccountSync");
  return settings;
}

export function LoadingScreen() {
  return (
    <section
      role="status"
      aria-label="Loading your NutriFree data"
      className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-[1.375rem] border border-border bg-surface p-6 text-center"
    >
      <span
        aria-hidden="true"
        className="size-8 rounded-full border-2 border-brand-border border-t-brand motion-safe:animate-spin"
      />
      <p className="text-sm font-medium text-ink-soft">Loading your NutriFree data…</p>
    </section>
  );
}

export function AccountSync({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();

  const path = usePathname();
  const [user, setUser] = useState<AccountUser>();
  const [linkedOnDevice, setLinkedOnDevice] = useState(false);
  const [status, setStatus] = useState<SyncStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const marker = useRef<SyncMarker | null>(null);
  const connected = useRef(false);
  const suppressChanges = useRef(false);
  const pending = useRef(false);
  const flush = useRef<(() => void) | undefined>(undefined);
  const refreshSaved = useRef<(() => void) | undefined>(undefined);

  const applySavedState = useCallback((state: AccountState | null) => {
    suppressChanges.current = true;
    try {
      if (state) useStore.setState(state);
      else useStore.getState().resetOnboarding();
    } finally {
      suppressChanges.current = false;
    }
  }, []);

  const connect = useCallback(async (account: AccountUser, importLocal: boolean, discardLocal = false) => {
    connected.current = false;
    setUser(account);
    setLinkedOnDevice(true);
    const remote = await syncRequest<CloudState>("/sync");
    if (remote.userId !== account.id) throw new Error("The signed-in account changed. Sign in again.");
    const previous = readMarker();

    const keepLocal = !discardLocal &&
      ((previous?.userId === account.id && (previous.pending || !remote.state)) ||
        (importLocal && !previous && !remote.state));
    const baseline = remote.state ? accountStateOf(remote.state) : undefined;
    if (keepLocal && baseline && previous?.pending && previous.revision !== remote.revision) {
      applySavedState(mergeAccount(previous.baseline, accountStateOf(useStore.getState()), baseline));
    } else if (!keepLocal) {
      applySavedState(baseline ?? null);
    }
    marker.current = { userId: account.id, revision: remote.revision, pending: keepLocal, baseline };
    writeMarker(marker.current);
    pending.current = keepLocal;
    connected.current = true;
    setStatus(keepLocal ? "saving" : "saved");
    flush.current?.();
  }, [applySavedState]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    let restoring = false;
    setLinkedOnDevice(Boolean(readMarker()));
    const restore = () => {
      if (connected.current || restoring) return;
      restoring = true;
      void restoreSession().then(async (account) => {
        if (cancelled) return;
        if (!account.email) {
          setUser(undefined);
          if (readMarker()) setLinkedOnDevice(true);
          setStatus("recovery");
          return;
        }
        await connect(account, false);
      }).catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof AccountError && error.status === 401) {
          setUser(undefined);
          if (readMarker()) setLinkedOnDevice(true);
          setStatus("recovery");
        } else {
          setStatus("offline");
        }
      }).finally(() => { restoring = false; });
    };
    const restoreWhenVisible = () => {
      if (document.visibilityState === "visible") restore();
    };
    restore();
    window.addEventListener("online", restore);
    window.addEventListener("focus", restore);
    document.addEventListener("visibilitychange", restoreWhenVisible);
    return () => {
      cancelled = true;
      window.removeEventListener("online", restore);
      window.removeEventListener("focus", restore);
      document.removeEventListener("visibilitychange", restoreWhenVisible);
    };
  }, [connect, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    let saving = false;
    let refreshing = false;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    async function rebase(current: SyncMarker) {
      const remote = await syncRequest<CloudState>("/sync");
      if (stopped || marker.current !== current) return;
      if (remote.userId !== current.userId || !remote.state || remote.revision <= current.revision) {
        connected.current = false;
        setStatus("conflict");
        return;
      }
      const baseline = accountStateOf(remote.state);
      applySavedState(mergeAccount(current.baseline, accountStateOf(useStore.getState()), baseline));
      marker.current = { userId: current.userId, revision: remote.revision, pending: true, baseline };
      writeMarker(marker.current);
    }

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
          previousMenus: previousMenusForDate(state, date),
          logs: state.logs.filter((log) => log.date === date),
        }).day;
        const result = await syncRequest<{ revision: number }>("/sync", "PUT", {
          userId: current.userId,
          revision: current.revision,
          state: { ...state, currentPlan: plan ? { date, meals: plan.meals, currency: plan.currency } : null },
        });
        if (stopped || marker.current?.userId !== current.userId) return;
        marker.current = { ...current, revision: result.revision, pending: pending.current, baseline: state };
        writeMarker(marker.current);
        setStatus(pending.current ? "saving" : "saved");
      } catch (error) {
        if (stopped) return;
        pending.current = true;
        if (error instanceof AccountError && error.status === 409) {
          try {
            await rebase(current);
          } catch {
            if (stopped) return;
            setStatus("offline");
            timer = setTimeout(() => { void save(); }, 10_000);
            return;
          }
        } else if (error instanceof AccountError && error.status === 401) {
          connected.current = false;
          setUser(undefined);
          setStatus("recovery");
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

    async function refreshCleanCopy() {
      const current = marker.current;
      if (!connected.current || !current || pending.current || saving || refreshing) return;
      refreshing = true;
      try {
        const remote = await syncRequest<CloudState>("/sync");
        if (stopped || marker.current !== current || pending.current || saving || !connected.current) return;
        if (remote.userId !== current.userId) {
          window.location.reload();
          return;
        }
        if (!remote.state || remote.revision <= current.revision) return;
        const baseline = accountStateOf(remote.state);
        applySavedState(baseline);
        marker.current = { ...current, revision: remote.revision, pending: false, baseline };
        writeMarker(marker.current);
      } catch (error) {
        if (stopped || marker.current !== current || pending.current || saving) return;
        if (error instanceof AccountError && error.status === 401) {
          connected.current = false;
          setUser(undefined);
          setStatus("recovery");
        }
      } finally {
        refreshing = false;
      }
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
      if (current) {
        const baseline = current.baseline ?? (!current.pending ? accountStateOf(previous) : undefined);
        const updated = { ...current, pending: true, baseline };
        writeMarker(updated);
        if (!marker.current) marker.current = updated;
      }
      schedule();
    });
    const reloadSaved = () => { void refreshCleanCopy(); };
    const syncWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (pending.current) void save();
      else reloadSaved();
    };
    refreshSaved.current = reloadSaved;
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") reloadSaved();
    }, 15_000);
    document.addEventListener("visibilitychange", syncWhenVisible);
    window.addEventListener("focus", reloadSaved);
    window.addEventListener("online", reloadSaved);
    window.addEventListener("online", schedule);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.clearInterval(refreshInterval);
      unsubscribe();
      window.removeEventListener("online", schedule);
      window.removeEventListener("online", reloadSaved);
      window.removeEventListener("focus", reloadSaved);
      document.removeEventListener("visibilitychange", syncWhenVisible);
      refreshSaved.current = undefined;
      flush.current = undefined;
    };
  }, [applySavedState, hydrated]);

  useEffect(() => { refreshSaved.current?.(); }, [path]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "checking") return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setMessage("");
    let enrolled = false;
    try {
      const account = await enrollEmail(email);
      enrolled = true;
      if (!readMarker()) {
        writeMarker({ userId: account.id, revision: 0, pending: true });
      }
      await connect(account, true);
    } catch (error) {
      if (enrolled) {
        if (error instanceof AccountError && error.status === 401) {
          setUser(undefined);
          setStatus("recovery");
        } else {
          setStatus("offline");
        }
      } else if (error instanceof AccountError && error.status === 409) {
        setMessage("This email is already linked. Use Open saved plan to get an email code.");
      } else {
        setMessage(error instanceof AccountError ? error.message : "Couldn’t connect. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  const settings = {
    user, linkedOnDevice, status, busy, message, submit,
    changeEmail: async (email: string) => { setUser(await updateLinkedEmail(email)); },
    loadSaved: () => {
      if (user) void connect(user, false, true).catch(() => setMessage("Couldn’t load the saved copy."));
    },
  };
  const personalPage = path === "/me" || path === "/meals" || path === "/progress" || path === "/scan";
  if (personalPage && (!hydrated || status === "checking")) return <LoadingScreen />;

  const showSyncNotice = linkedOnDevice && (path === "/" || path === "/meals" || path === "/progress") &&
    (status === "recovery" || status === "offline" || status === "conflict");
  return (
    <EmailContext.Provider value={settings}>
      {showSyncNotice ? (
        <section aria-label="Account sync" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-border bg-brand-soft px-4 py-3">
          <p role="status" className="text-sm text-ink">
            {status === "recovery"
              ? "Reconnect to sync this device. Your dashboard is showing the copy saved on this device."
              : "Sync is paused. Your latest changes may only be visible on this device."}
          </p>
          {status === "recovery"
            ? <ButtonLink href="/recover" variant="secondary" compact>Reconnect saved plan</ButtonLink>
            : <ButtonLink href="/me" variant="secondary" compact>Check sync status</ButtonLink>}
        </section>
      ) : null}
      {children}
    </EmailContext.Provider>
  );
}

export function EmailForm() {
  const { submit, busy, message } = useEmailSettings();
  return (
    <>
      {busy ? <LoadingScreen /> : null}
      <form onSubmit={submit} aria-busy={busy} className={busy ? "hidden" : "grid grid-cols-1 items-end gap-x-3 gap-y-2.5 sm:grid-cols-[minmax(0,1fr)_auto]"}>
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
      <ButtonLink href="/recover" variant="secondary" compact className="mt-2">Open saved plan</ButtonLink>
      {message ? <p className="mt-2 text-sm" role="alert">{message}</p> : null}
    </>
  );
}

export function EmailSettingsCard() {
  const { user, linkedOnDevice, status, loadSaved, changeEmail } = useEmailSettings();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [emailError, setEmailError] = useState("");

  async function saveEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setEmailError("");
    try {
      await changeEmail(String(new FormData(event.currentTarget).get("newEmail")).trim());
      setEditing(false);
    } catch (error) {
      setEmailError(error instanceof AccountError ? error.message : "Couldn’t update your email. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card className="space-y-3 border-brand-border/80 sm:px-6">
      <h2 className="font-display text-lg font-semibold">{user || linkedOnDevice ? "Linked email" : "Back up your progress"}</h2>
      {user ? (
        <div className="space-y-1">
          <label className="block text-sm font-medium">
            Email
            <input type="email" readOnly value={user.email ?? ""} placeholder={user.email ?? "Linked email"}
              className="mt-1 block w-full rounded-xl border border-border bg-surface-2 p-3" />
          </label>
          <p className="text-sm text-ink-soft" role="status">
            {status === "saved" ? "Your meal plan and progress are synced to this email."
              : status === "conflict" ? "The server has a newer copy. Your changes are still on this device."
                : status === "offline" ? "Changes are waiting to sync. Keep this tab open until you’re back online."
                  : "Syncing your data…"}
          </p>
          {editing ? (
            <form onSubmit={saveEmail} className="space-y-3 pt-2">
              <label className="block text-sm font-medium">
                New email address
                <input name="newEmail" type="email" autoComplete="email" required maxLength={254}
                  className="mt-1 block w-full rounded-xl border border-border bg-surface-2 p-3" />
              </label>
              {emailError ? <p role="alert" className="text-sm text-danger">{emailError}</p> : null}
              <Button type="submit" disabled={saving}>{saving ? "Updating…" : "Update email address"}</Button>
              <Button variant="ghost" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
            </form>
          ) : (
            <Button variant="secondary" onClick={() => { setEmailError(""); setEditing(true); }}>Change email</Button>
          )}
          {status === "conflict" ? (
            <Button variant="secondary" onClick={loadSaved}>Discard local changes and load saved copy</Button>
          ) : null}
        </div>
      ) : linkedOnDevice ? (
        <>
          <p className="text-sm text-ink-soft" role="status">
            {status === "recovery"
              ? "Your plan is linked. Enter a one-time code to reconnect this browser and resume syncing."
              : "Your plan is linked. The saved copy is available on this device while we reconnect."}
          </p>
          {status === "recovery" ? <ButtonLink href="/recover" variant="secondary" compact>Open saved plan</ButtonLink> : null}
        </>
      ) : <EmailForm />}
    </Card>
  );
}
