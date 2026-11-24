"use client";

import { usePathname } from "next/navigation";
import { guessRegion } from "@nutrifree/data";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { accountStateOf, todayIso, useHydrated, useIsOnboarded, useStore, type AccountState } from "@/lib/store";
import {
  AccountError, enrollEmail, restoreSession, syncRequest, updateLinkedEmail,
  type AccountUser, type CloudState,
} from "@/lib/account-api";
import { derive, previousMenusForDate } from "@/lib/derive";
import { buildDraft } from "@/lib/onboarding";
import { mergeAccount } from "@/lib/merge-account";
import { isTier, pricingRegionOf } from "@/lib/tiers";
import { Button, ButtonLink, Card } from "./ui";

const LINKED_KEY = "nutrifree-device-linked";
const LEGACY_STATE_KEY = "nutrifree-v1";
const LEGACY_SYNC_KEY = "nutrifree-sync";
const SYNC_READ_INTERVAL_MS = 30 * 60 * 1000;
const EMAIL_TIP = "Attach your email to back up your meal plan and progress from this browser.";
type SyncMarker = { userId: string; revision: number; pending: boolean; baseline?: AccountState };
type SyncStatus = "checking" | "saving" | "saved" | "offline" | "conflict" | "recovery";

function takeLegacyState() {
  try {
    const storedMarker = localStorage.getItem(LEGACY_SYNC_KEY);
    const storedState = localStorage.getItem(LEGACY_STATE_KEY);
    localStorage.removeItem(LEGACY_SYNC_KEY);
    localStorage.removeItem(LEGACY_STATE_KEY);
    const marker = JSON.parse(storedMarker ?? "null") as SyncMarker | null;
    if (!marker || typeof marker.userId !== "string" || !Number.isInteger(marker.revision)) return null;
    markLinkedDevice();
    const legacy = marker.pending ? JSON.parse(storedState ?? "null") : null;
    const state = legacy?.state as Partial<AccountState> | undefined;
    if (state?.region && legacy.version === 1 && state.answers?.budget) {
      const { currency } = pricingRegionOf(state.region);
      if (currency === "SAR" || currency === "JPY") state.answers.budget = null;
    }
    return { marker, state };
  } catch {
    return null;
  }
}

function markLinkedDevice() {
  try {
    localStorage.setItem(LINKED_KEY, "1");
  } catch {
    // The API session works even when browser storage is blocked.
  }
}

type EmailSettings = {
  user?: AccountUser;
  linkedOnDevice: boolean;
  status: SyncStatus;
  busy: boolean;
  message: string;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  changeEmail: (email: string) => Promise<void>;
  reconnect: (account: AccountUser) => Promise<void>;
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
  const onboarded = useIsOnboarded();

  const path = usePathname();
  const [user, setUser] = useState<AccountUser>();
  const [linkedOnDevice, setLinkedOnDevice] = useState(false);
  const [status, setStatus] = useState<SyncStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [online, setOnline] = useState(true);
  const marker = useRef<SyncMarker | null>(null);
  const connected = useRef(false);
  const suppressChanges = useRef(false);
  const pending = useRef(false);
  const flush = useRef<(() => void) | undefined>(undefined);
  const refreshSaved = useRef<(() => void) | undefined>(undefined);
  const restoreSaved = useRef<(() => void) | undefined>(undefined);
  const scheduleRead = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    if (useStore.getState().hydrated) return;
    const legacy = takeLegacyState();
    try {
      setLinkedOnDevice(localStorage.getItem(LINKED_KEY) === "1");
    } catch {
      setLinkedOnDevice(Boolean(legacy?.marker));
    }
    if (legacy?.state) {
      marker.current = legacy.marker;
      pending.current = true;
      useStore.setState(accountStateOf({
        ...useStore.getState(),
        ...legacy.state,
        tier: isTier(legacy.state.tier) ? legacy.state.tier : useStore.getState().tier,
      }));
    } else {
      useStore.setState({ region: guessRegion({
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        locale: navigator.language,
      }) });
    }
    useStore.getState().setHydrated();
  }, []);

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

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
    markLinkedDevice();
    const remote = await syncRequest<CloudState>("/sync");
    if (remote.userId !== account.id) throw new Error("The signed-in account changed. Sign in again.");
    const previous = marker.current;
    const hasPending = previous?.userId === account.id && pending.current;

    const keepLocal = !discardLocal &&
      ((previous?.userId === account.id && (hasPending || !remote.state)) ||
        (importLocal && !previous && !remote.state));
    const baseline = remote.state ? accountStateOf(remote.state) : undefined;
    if (keepLocal && baseline && hasPending && previous.revision !== remote.revision) {
      const previousBaseline = previous.baseline ? accountStateOf(previous.baseline) : undefined;
      applySavedState(mergeAccount(previousBaseline, accountStateOf(useStore.getState()), baseline));
    } else if (!keepLocal) {
      applySavedState(baseline ?? null);
    }
    marker.current = { userId: account.id, revision: remote.revision, pending: keepLocal, baseline };
    pending.current = keepLocal;
    connected.current = true;
    scheduleRead.current?.();
    setStatus(keepLocal ? "saving" : "saved");
    flush.current?.();
  }, [applySavedState]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    let restoring = false;
    let retryTimer: ReturnType<typeof setTimeout>;
    let retries = 0;
    const restore = () => {
      if (connected.current || restoring || !navigator.onLine) return;
      clearTimeout(retryTimer);
      restoring = true;
      void restoreSession().then(async (account) => {
        if (cancelled) return;
        if (!account.email) {
          setUser(undefined);
          setStatus("recovery");
          return;
        }
        await connect(account, false);
        retries = 0;
      }).catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof AccountError && error.status === 401) {
          setUser(undefined);
          setStatus("recovery");
        } else {
          setStatus("offline");
          if (retries < 2 && (error instanceof AccountError
            ? error.status === 429 || error.status >= 500
            : error instanceof TypeError || error instanceof DOMException)) {
            retries += 1;
            retryTimer = setTimeout(restore, 10_000 * retries);
          }
        }
      }).finally(() => { restoring = false; });
    };
    const restoreWhenVisible = () => {
      if (document.visibilityState === "visible") restore();
    };
    restoreSaved.current = restore;
    restore();
    window.addEventListener("online", restore);
    window.addEventListener("focus", restore);
    document.addEventListener("visibilitychange", restoreWhenVisible);
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      restoreSaved.current = undefined;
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
    let readTimer: ReturnType<typeof setTimeout>;
    let nextReadAt = 0;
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
      planNextRead();
      refreshing = true;
      try {
        const remote = await syncRequest<CloudState>("/sync");
        if (stopped || marker.current !== current || pending.current || saving || !connected.current) return;
        if (remote.userId !== current.userId) {
          window.location.reload();
          return;
        }
        setStatus("saved");
        if (!remote.state || remote.revision <= current.revision) return;
        const baseline = accountStateOf(remote.state);
        applySavedState(baseline);
        marker.current = { ...current, revision: remote.revision, pending: false, baseline };
      } catch (error) {
        if (stopped || marker.current !== current || pending.current || saving) return;
        if (error instanceof AccountError && error.status === 401) {
          connected.current = false;
          setUser(undefined);
          setStatus("recovery");
        } else {
          setStatus("offline");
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
      if (connected.current) setStatus("saving");
      schedule();
    });
    const reloadSaved = () => { void refreshCleanCopy(); };
    function planNextRead() {
      clearTimeout(readTimer);
      nextReadAt = Date.now() + SYNC_READ_INTERVAL_MS;
      readTimer = setTimeout(syncWhenDue, SYNC_READ_INTERVAL_MS);
    }
    function syncWhenDue() {
      if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() < nextReadAt) return;
      if (pending.current || saving) {
        clearTimeout(readTimer);
        readTimer = setTimeout(syncWhenDue, 10_000);
        return;
      }
      reloadSaved();
    }
    const protectPendingChanges = (event: BeforeUnloadEvent) => {
      if (!pending.current && !saving) return;
      if (!marker.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const syncWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (pending.current) void save();
      else syncWhenDue();
    };
    refreshSaved.current = reloadSaved;
    scheduleRead.current = planNextRead;
    document.addEventListener("visibilitychange", syncWhenVisible);
    window.addEventListener("focus", syncWhenDue);
    window.addEventListener("online", syncWhenDue);
    window.addEventListener("online", schedule);
    window.addEventListener("beforeunload", protectPendingChanges);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(readTimer);
      unsubscribe();
      window.removeEventListener("online", schedule);
      window.removeEventListener("online", syncWhenDue);
      window.removeEventListener("focus", syncWhenDue);
      window.removeEventListener("beforeunload", protectPendingChanges);
      document.removeEventListener("visibilitychange", syncWhenVisible);
      refreshSaved.current = undefined;
      scheduleRead.current = undefined;
      flush.current = undefined;
    };
  }, [applySavedState, hydrated]);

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
    reconnect: async (account: AccountUser) => {
      try {
        await connect(account, false);
      } catch (error) {
        setStatus(error instanceof AccountError && error.status === 401 ? "recovery" : "offline");
      }
    },
  };
  const personalPage = path === "/" || path === "/me" || path === "/meals" || path === "/progress" || path === "/scan";
  const reconnect = personalPage && status === "recovery" && (linkedOnDevice || onboarded);
  const unavailable = !online || (personalPage && status === "offline");
  const conflict = personalPage && status === "conflict";
  if (unavailable || reconnect || conflict) {
    return (
      <Card className="space-y-3" role="region" aria-label="Account sync">
        <h1 className="font-display text-xl font-semibold">
          {unavailable ? "NutriFree needs a connection" : reconnect ? "Reconnect your saved plan" : "Your plan needs to sync"}
        </h1>
        <p className="text-sm text-ink-soft">
          {unavailable
            ? "Check your connection and try again to load your latest plan."
            : reconnect
              ? "Enter an email code to load the same plan and progress you use on your other devices."
              : "We couldn’t reconcile this device with your saved plan."}
        </p>
        {unavailable ? (
          <Button type="button" onClick={() => {
            if (!navigator.onLine) return;
            if (!connected.current) restoreSaved.current?.();
            else if (pending.current) flush.current?.();
            else refreshSaved.current?.();
          }}>Try again</Button>
        ) : reconnect ? (
          <ButtonLink href="/recover">Reconnect saved plan</ButtonLink>
        ) : (
          <Button type="button" variant="secondary" onClick={() => {
            if (user) void connect(user, false, true).catch(() => setStatus("offline"));
          }}>
            Discard local changes and load saved plan
          </Button>
        )}
      </Card>
    );
  }
  if (personalPage && path !== "/" && (!hydrated || status === "checking")) return <LoadingScreen />;
  return (
    <EmailContext.Provider value={settings}>
      {linkedOnDevice && personalPage && path !== "/me" && status === "saving" ? (
        <p aria-live="polite" className="mb-2 text-sm text-ink-soft">Saving your changes…</p>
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
  const { user, linkedOnDevice, status, changeEmail } = useEmailSettings();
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
            {status === "saved" ? "Your meal plan and progress are synced to this email." : "Syncing your data…"}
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
        </div>
      ) : linkedOnDevice ? (
        <>
          <p className="text-sm text-ink-soft" role="status">
            {status === "recovery"
              ? "Your plan is linked. Enter a one-time code to reconnect this browser and resume syncing."
              : "Checking your saved plan…"}
          </p>
          {status === "recovery" ? <ButtonLink href="/recover" variant="secondary" compact>Open saved plan</ButtonLink> : null}
        </>
      ) : <EmailForm />}
    </Card>
  );
}
