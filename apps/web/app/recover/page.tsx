"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useEmailSettings } from "@/components/AccountSync";
import { Button, ButtonLink, Card } from "@/components/ui";
import { AccountError } from "@/lib/account-api";

export default function RecoverPage() {
  const { redeemRecovery } = useEmailSettings();
  const router = useRouter();
  const token = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    token.current ??= new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", "/recover");
    }
    setReady(token.current !== null);
  }, []);

  async function openPlan() {
    if (!token.current || busy) return;
    setBusy(true);
    setError("");
    try {
      await redeemRecovery(token.current);
      token.current = null;
      router.replace("/");
    } catch (error) {
      setError(error instanceof AccountError ? error.message : "Couldn’t open the dashboard. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md space-y-4">
      <h1 className="font-display text-2xl font-semibold">Open your saved plan</h1>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {ready ? (
        <Button onClick={() => { void openPlan(); }} disabled={busy} full>
          {busy ? "Opening your dashboard…" : "Open my dashboard"}
        </Button>
      ) : (
        <p className="text-sm text-ink-soft">Open the link from your recovery email, or request another from NutriFree.</p>
      )}
      <ButtonLink href="/" variant="secondary" full>Back to NutriFree</ButtonLink>
    </Card>
  );
}
