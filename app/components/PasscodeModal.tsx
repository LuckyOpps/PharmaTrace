"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { KeyRound, Loader2, ShieldCheck, X } from "lucide-react";

export type AppRole = "ADMIN" | "SUPPLY_CHAIN" | "VERIFIER";

interface PasscodeModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (role: AppRole) => void;
}

export function PasscodeModal({
  open,
  onClose,
  onSuccess,
}: PasscodeModalProps) {
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const value = passcode.trim();
    if (!value) {
      setError("Enter your access passcode.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: value }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        role?: AppRole;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.role) {
        setError(data.error || "Invalid passcode.");
        return;
      }
      setPasscode("");
      onSuccess(data.role);
      onClose();
    } catch {
      setError("Network error while verifying passcode.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="passcode-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <motion.div
            key="passcode-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="passcode-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 12, filter: "blur(5px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.97, y: 8, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="hud-panel w-full max-w-sm rounded-[2px]"
          >
            <div className="hud-chrome-bar flex items-center justify-between px-3.5 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 bg-[#7DD3FC]" aria-hidden="true" />
                <span
                  id="passcode-modal-title"
                  className="font-hud text-xs font-bold uppercase tracking-[0.14em] text-[#F8FAFC]"
                >
                  {"<< AUTH.ACCESS // RBAC"}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close passcode dialog"
                className="flex h-7 w-7 items-center justify-center rounded-[2px] text-slate-200 transition hover:bg-slate-950/40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="flex items-center gap-2.5 text-xs text-[#94A3B8]">
                <KeyRound className="h-4 w-4 shrink-0 text-[#7DD3FC]" />
                <span>Enter authorized passcode to unlock elevated HUD modules.</span>
              </div>

              <div>
                <label
                  htmlFor="rolePasscode"
                  className="font-hud mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E2E8F0]"
                >
                  ACCESS.KEY
                </label>
                <input
                  id="rolePasscode"
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="••••"
                  className="hud-input min-h-[44px] w-full rounded-[2px] px-3.5 py-2.5 text-center font-mono text-base tracking-[0.28em] outline-none focus:border-[#7DD3FC]"
                />
              </div>

              {error ? (
                <motion.p
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-[2px] border border-[#F87171]/50 bg-[#7F1D1D]/35 px-3 py-2 text-xs text-rose-200"
                >
                  {error}
                </motion.p>
              ) : null}

              <div className="hud-subpanel space-y-1.5 rounded-[2px] p-3 text-[11px] text-[#94A3B8]">
                <p className="font-hud flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E2E8F0]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                  ACCESS.TIERS
                </p>
                <ul className="space-y-1">
                  <li>
                    <strong className="text-[#7DD3FC]">ADMIN:</strong> Manufacture, Recall, Transfer &amp; Verify
                  </li>
                  <li>
                    <strong className="text-[#FBBF24]">SUPPLY:</strong> Transfer &amp; Verify
                  </li>
                  <li>
                    <strong className="text-[#34D399]">PUBLIC:</strong> Verify &amp; Scan (open)
                  </li>
                </ul>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="hud-btn-chrome font-hud min-h-[42px] flex-1 rounded-[2px] px-3 text-xs font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  disabled={submitting}
                  whileTap={{ scale: 0.97 }}
                  className="hud-btn-ice font-hud inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-[2px] px-4 text-xs font-bold uppercase tracking-wider disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Unlock
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
