"use client";

import { useState } from "react";
import { Lock } from "lucide-react";

interface PinGateModalProps {
  isSettingLocalPin?: boolean;
  onUnlock: (pin: string) => Promise<boolean>;
  onCancelSetup?: () => void;
}

export function PinGateModal({
  isSettingLocalPin = false,
  onUnlock,
  onCancelSetup,
}: PinGateModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pin.trim();
    if (!trimmed) return;
    if (isSettingLocalPin && trimmed.length < 4) {
      setError("Please enter a passcode with at least 4 characters.");
      return;
    }

    setSubmitting(true);
    setError(null);
    const ok = await onUnlock(trimmed);
    if (!ok) {
      setError("Incorrect passcode. Please try again.");
    }
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-canvas px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-sand bg-surface p-6"
      >
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-header text-header-fg">
            <Lock className="h-4 w-4 text-accent" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">
              {isSettingLocalPin ? "Set Screen Lock Passcode" : "Kashy's Ledger Locked"}
            </h2>
            <p className="text-xs text-slate">
              {isSettingLocalPin
                ? "Create a passcode to lock this browser session (or set DASHBOARD_PIN in .env.local)"
                : "Enter your passcode to unlock the dashboard"}
            </p>
          </div>
        </div>

        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder={isSettingLocalPin ? "New Passcode (min 4 chars)" : "Dashboard Passcode"}
          autoFocus
          className="w-full rounded-lg border border-sand bg-canvas px-3.5 py-2.5 text-base text-ink placeholder:text-slate focus:border-accent focus:outline-none sm:text-sm"
        />

        {error && <p className="mt-2 text-xs text-loss">{error}</p>}

        <div className="mt-4 flex gap-2">
          {isSettingLocalPin && onCancelSetup && (
            <button
              type="button"
              onClick={onCancelSetup}
              className="flex-1 rounded-lg border border-sand bg-surface py-2.5 text-sm font-medium text-ink transition-colors hover:bg-muted"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 rounded-lg bg-accent py-2.5 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {submitting
              ? "Verifying..."
              : isSettingLocalPin
                ? "Set & Lock"
                : "Unlock Dashboard"}
          </button>
        </div>
      </form>
    </div>
  );
}
