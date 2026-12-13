"use client";

import { useState } from "react";
import { Lock } from "lucide-react";

interface PinGateModalProps {
  onUnlock: (pin: string) => Promise<boolean>;
}

export function PinGateModal({ onUnlock }: PinGateModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setSubmitting(true);
    setError(null);
    const ok = await onUnlock(pin.trim());
    if (!ok) {
      setError("Incorrect passcode. Please check DASHBOARD_PIN and try again.");
    }
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/95 px-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-sand bg-surface p-6 shadow-xl"
      >
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-header text-header-fg">
            <Lock className="h-4 w-4 text-accent" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">
              Aurelia Ledger Locked
            </h2>
            <p className="text-xs text-slate">
              Enter your deployment passcode to continue
            </p>
          </div>
        </div>

        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Dashboard Passcode"
          autoFocus
          className="w-full rounded-lg border border-sand bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-slate focus:border-accent focus:outline-none"
        />

        {error && <p className="mt-2 text-xs text-loss">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-4 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {submitting ? "Verifying..." : "Unlock Dashboard"}
        </button>
      </form>
    </div>
  );
}
