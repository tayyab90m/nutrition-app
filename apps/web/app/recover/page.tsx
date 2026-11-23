"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useEmailSettings } from "@/components/AccountSync";
import { AppLink } from "@/components/AppLink";
import { Button, Card } from "@/components/ui";
import { AccountError, confirmRecoveryCode, requestRecoveryCode } from "@/lib/account-api";

export default function RecoverPlan() {
  const router = useRouter();
  const { reconnect } = useEmailSettings();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      if (sent) {
        const { user } = await confirmRecoveryCode(email, String(data.get("code")));
        await reconnect(user);
        router.replace("/");
        return;
      }
      await requestRecoveryCode(email);
      setSent(true);
    } catch (cause) {
      setError(cause instanceof AccountError ? cause.message : "Couldn’t connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-lg space-y-4">
      <h1 className="font-display text-2xl font-semibold">Open your saved plan</h1>
      <p role={sent ? "status" : undefined} className="text-sm text-ink-soft">
        {sent
          ? `If you have a saved plan at ${email}, a code will arrive shortly. Enter it within 15 minutes.`
          : "Enter the email you used to save your plan."}
      </p>
      <form onSubmit={submit} className="space-y-3" aria-busy={busy}>
        {sent ? (
          <label className="block text-sm font-medium">
            Email code
            <input key="code" name="code" autoComplete="one-time-code" autoCapitalize="none"
              spellCheck={false} required minLength={12} maxLength={12}
              className="mt-1 block w-full rounded-xl border border-border bg-surface-2 p-3" />
          </label>
        ) : (
          <label className="block text-sm font-medium">
            Saved plan email
            <input key="email" type="email" autoComplete="email" required maxLength={254}
              value={email} onChange={(event) => setEmail(event.target.value)}
              className="mt-1 block w-full rounded-xl border border-border bg-surface-2 p-3" />
          </label>
        )}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" disabled={busy}>{sent ? "Open dashboard" : "Send code"}</Button>
        {sent ? (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => {
            setSent(false);
            setError("");
          }}>Request another code</Button>
        ) : null}
      </form>
      <AppLink href="/" className="text-sm font-semibold text-brand">Back to NutriFree</AppLink>
    </Card>
  );
}
