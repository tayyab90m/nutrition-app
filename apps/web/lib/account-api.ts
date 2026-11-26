import type { AccountState } from "./store";

export interface AccountUser {
  id: string;
  email: string | null;
  emailVerified: boolean;
  kind: "guest" | "registered";
}

export interface CloudState {
  userId: string;
  revision: number;
  state: AccountState | null;
}

export class AccountError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

let csrfToken: string | undefined;
let refresh: Promise<AccountUser> | undefined;
let pendingRenewal: string | undefined;
const RENEWAL_KEY = "nutrifree-pending-renewal";

function renewalId() {
  try {
    const shared = localStorage.getItem(RENEWAL_KEY);
    if (shared) return shared;
    pendingRenewal ??= crypto.randomUUID();
    localStorage.setItem(RENEWAL_KEY, pendingRenewal);
  } catch {
    pendingRenewal ??= crypto.randomUUID();
  }
  return pendingRenewal;
}

function clearRenewal() {
  pendingRenewal = undefined;
  try {
    localStorage.removeItem(RENEWAL_KEY);
  } catch {
    // Storage may be unavailable in a private browsing context.
  }
}

async function request<T>(path: string, method = "GET", body?: unknown, retryCsrf = true): Promise<T> {
  if (method !== "GET" && !csrfToken) {
    csrfToken = (await request<{ csrfToken: string }>("/auth/csrf")).csrfToken;
  }
  const response = await fetch(`/api/nutrifree${path}`, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    signal: AbortSignal.timeout(45_000),
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(method === "GET" || !csrfToken ? {} : { "x-csrf-token": csrfToken }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  const message = result?.error?.message;
  if (retryCsrf && method !== "GET" && response.status === 403 &&
    (message === "Missing csrf secret" || message === "Invalid csrf token")) {
    csrfToken = undefined;
    return request<T>(path, method, body, false);
  }
  if (!response.ok) throw new AccountError(response.status, message ?? "The server is temporarily unavailable.");
  if (result?.csrfToken) csrfToken = result.csrfToken;
  return result as T;
}

function refreshSession() {
  refresh ??= (async () => {
    const renew = async () => {
      // Another tab may have renewed the shared cookies while we waited.
      try {
        const { user } = await request<{ user: AccountUser }>("/auth/me");
        if (!user) throw new AccountError(502, "The account service returned an incomplete response.");
        clearRenewal();
        return user;
      } catch (error) {
        if (!(error instanceof AccountError) || error.status !== 401) throw error;
      }
      // The cookie may have changed since another tab obtained our cached token.
      // Get a token for the current cookie before attempting refresh.
      csrfToken = undefined;
      const body = { renewalId: renewalId() };
      try {
        const { user } = await request<{ user: AccountUser }>("/auth/refresh", "POST", body);
        if (!user) throw new AccountError(502, "The session renewal response was incomplete.");
        clearRenewal();
        return user;
      } catch (error) {
        if (error instanceof AccountError && error.status === 401) clearRenewal();
        throw error;
      }
    };
    return navigator.locks ? navigator.locks.request("nutrifree-auth-refresh", renew) : renew();
  })().finally(() => { refresh = undefined; });
  return refresh;
}

export function restoreSession() {
  return refreshSession();
}

export async function enrollEmail(email: string) {
  return (await request<{ user: AccountUser }>("/auth/email", "POST", { email })).user;
}

export async function updateLinkedEmail(email: string) {
  return (await syncRequest<{ user: AccountUser }>("/auth/email", "PATCH", { email })).user;
}

export async function syncRequest<T>(path: string, method?: string, body?: unknown) {
  try {
    return await request<T>(path, method, body);
  } catch (error) {
    if (!(error instanceof AccountError) || error.status !== 401) throw error;
    await refreshSession();
    return request<T>(path, method, body);
  }
}

export function requestRecoveryCode(email: string) {
  return request<{ ok: true }>("/auth/recovery", "POST", { email });
}

export function confirmRecoveryCode(email: string, code: string) {
  return request<{ user: AccountUser }>("/auth/recovery/confirm", "POST", { email, code });
}
