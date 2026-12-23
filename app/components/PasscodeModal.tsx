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
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
        >
          <motion.div
            key="passcode-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="passcode-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 14, filter: "blur(6px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.96, y: 8, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="y2k-window w-full max-w-sm overflow-hidden rounded-2xl"
          >
            {/* Glossy OS Title Bar */}
            <div className="y2k-titlebar flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="chrome-dot bg-gradient-to-b from-[#93c5fd] to-[#2563eb]" />
                  <span className="chrome-dot bg-gradient-to-b from-white to-slate-300" />
                  <span className="chrome-dot bg-gradient-to-b from-slate-200 to-slate-400" />
                </div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#334155]">
                  auth_access.sys
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close passcode dialog"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#475569] transition hover:bg-white/70 hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200/80 bg-gradient-to-b from-white to-blue-50 text-[#2563EB] shadow-xs">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="passcode-modal-title"
                    className="text-base font-bold text-[#0F172A]"
                  >
                    Role Access
                  </h2>
                  <p className="text-xs text-[#334155]">
                    Unlock Supply Chain or Admin controls
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="rolePasscode"
                    className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                  >
                    Passcode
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
                    className="y2k-input min-h-[44px] w-full rounded-xl px-3.5 py-2.5 text-center font-mono text-base tracking-[0.28em] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>

                {error ? (
                  <motion.p
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs font-medium text-rose-700"
                  >
                    {error}
                  </motion.p>
                ) : null}

                <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-white/60 p-3 text-[11px] text-[#334155]">
                  <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                    Access tiers
                  </p>
                  <ul className="space-y-1">
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
                      <span><strong className="text-[#0F172A]">Admin:</strong> Manufacture, Recall, Transfer &amp; Verify</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0891B2]" />
                      <span><strong className="text-[#0F172A]">Supply Chain:</strong> Transfer &amp; Verify</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
                      <span><strong className="text-[#0F172A]">Public Verifier:</strong> Verify &amp; Scan (open)</span>
                    </li>
                  </ul>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="y2k-btn-silver min-h-[44px] flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <motion.button
                    type="submit"
                    disabled={submitting}
                    whileTap={{ scale: 0.97 }}
                    className="y2k-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    <span className="relative z-10">Unlock</span>
                  </motion.button>
                </div>
              </form>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
