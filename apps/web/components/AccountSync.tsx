"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { accountStateOf, todayIso, useHydrated, useStore } from "@/lib/store";
import {
  AccountError, enrollEmail, restoreSession, syncRequest, type AccountUser, type CloudState,
} from "@/lib/account-api";
import { derive } from "@/lib/derive";
import { buildDraft } from "@/lib/onboarding";
import { Button, Card } from "./ui";

const ACCOUNT_KEY = "nutrifree-sync";
const EMAIL_TIP = "Your email links your meal plans and progress to one record. This browser keeps your access.";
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

export function AccountSync() {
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
  const flush = useRef<(() => void) | undefined>(undefined);

  async function connect(account: AccountUser, importLocal: boolean, discardLocal = false) {
    connected.current = false;
    const remote = await syncRequest<CloudState>("/sync");
    if (remote.userId !== account.id) throw new Error("The signed-in account changed. Sign in again.");
    const previous = readMarker();
    setUser(account);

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
    writeMarker(marker.current);
    pending.current = keepLocal;
    connected.current = true;
    setStatus(keepLocal ? "saving" : "saved");
    flush.current?.();
  }

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const restore = () => {
      if (connected.current) return;
      void restoreSession().then(async (account) => {
        if (cancelled || !account.email) return;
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
        writeMarker(marker.current);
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
      if (current) writeMarker({ ...current, pending: true });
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

  if (!hydrated || (path !== "/" && path !== "/me")) return null;

  return (
    <Card className="mb-5">
      {user ? (
        <div className="space-y-2">
          <p className="text-sm font-semibold">{user.email}</p>
          <p className="text-sm text-ink-soft" role="status">
            {status === "saved" ? "Synced to your account."
              : status === "conflict" ? "Another device has a newer copy. Your changes are still on this device."
                : status === "offline" ? "Saved on this device. Sync will retry when it can connect."
                  : "Syncing your data…"}
          </p>
          {status === "conflict" ? (
            <Button variant="secondary" onClick={() => {
              void connect(user, false, true).catch(() => setMessage("Couldn’t load the saved copy."));
            }}>Discard local changes and load saved copy</Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold">Save your progress</h2>
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm font-medium">
              Email
              <input name="email" type="email" autoComplete="email" required maxLength={254}
                aria-describedby="account-email-tip" className="mt-1 block w-full rounded-xl border border-border bg-surface-2 p-3" />
            </label>
            <p id="account-email-tip" className="text-sm text-ink-soft">{EMAIL_TIP}</p>
            <Button type="submit" disabled={busy || status === "checking"}>Save email</Button>
          </form>
        </div>
      )}
      {message ? <p className="mt-2 text-sm" role="alert">{message}</p> : null}
    </Card>
  );
}
