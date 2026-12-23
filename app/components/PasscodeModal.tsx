"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Eye,
  EyeOff,
  Factory,
  KeyRound,
  Loader2,
  Lock,
  ScanLine,
  Truck,
  X,
} from "lucide-react";

export type AppRole = "ADMIN" | "SUPPLY_CHAIN" | "VERIFIER";

interface PasscodeModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (role: AppRole) => void;
}

const ROLE_CARDS: Array<{
  key: AppRole;
  title: string;
  description: string;
  requiresPasscode: boolean;
  icon: typeof Factory;
  accentText: string;
  activeRing: string;
  iconBg: string;
}> = [
  {
    key: "ADMIN",
    title: "Admin",
    description: "Manufacture, recall, transfer & verify batches",
    requiresPasscode: true,
    icon: Factory,
    accentText: "text-indigo-300",
    activeRing: "border-indigo-400/70 bg-indigo-500/12",
    iconBg: "bg-indigo-500/20 text-indigo-300",
  },
  {
    key: "SUPPLY_CHAIN",
    title: "Supply",
    description: "Transfer custody & verify shipments",
    requiresPasscode: true,
    icon: Truck,
    accentText: "text-sky-300",
    activeRing: "border-sky-400/70 bg-sky-500/12",
    iconBg: "bg-sky-500/20 text-sky-300",
  },
  {
    key: "VERIFIER",
    title: "Public",
    description: "Verify & scan authenticity — always open",
    requiresPasscode: false,
    icon: ScanLine,
    accentText: "text-emerald-300",
    activeRing: "border-emerald-400/70 bg-emerald-500/12",
    iconBg: "bg-emerald-500/20 text-emerald-300",
  },
];

export function PasscodeModal({
  open,
  onClose,
  onSuccess,
}: PasscodeModalProps) {
  const [selectedTier, setSelectedTier] = useState<AppRole>("ADMIN");
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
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

    // Public role needs no passcode — log out cleanly if requested
    if (selectedTier === "VERIFIER") {
      setSubmitting(true);
      setError(null);
      try {
        await fetch("/api/auth/logout", { method: "POST" });
        setPasscode("");
        onSuccess("VERIFIER");
        onClose();
      } catch {
        setError("Could not switch to Public mode.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const value = passcode.trim();
    if (!value) {
      setError("Enter your passcode to unlock this role.");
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

  const needsPasscode = selectedTier !== "VERIFIER";

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="passcode-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1020]/70 p-4 backdrop-blur-md"
        >
          <motion.div
            key="passcode-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="passcode-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 16, filter: "blur(8px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.96, y: 10, filter: "blur(6px)" }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-2026 w-full max-w-md rounded-3xl p-6 sm:p-7"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-indigo-300 shadow-inner">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="passcode-modal-title"
                    className="text-lg font-bold tracking-tight text-white"
                  >
                    Role Access
                  </h2>
                  <p className="text-xs text-slate-400">
                    Enter your passcode to unlock chain actions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close role access modal"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {/* Interactive Tier Selector Cards */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-400">
                  Select access tier
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {ROLE_CARDS.map((tier) => {
                    const Icon = tier.icon;
                    const isSelected = selectedTier === tier.key;
                    return (
                      <motion.button
                        key={tier.key}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={() => {
                          setSelectedTier(tier.key);
                          setError(null);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                          isSelected
                            ? tier.activeRing
                            : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tier.iconBg}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-sm font-semibold text-white">
                              {tier.title}
                              {!tier.requiresPasscode ? (
                                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                                  Open
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-xs text-slate-400">
                              {tier.description}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? "border-transparent bg-white text-slate-950"
                              : "border-white/15 text-slate-500"
                          }`}
                        >
                          {isSelected ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : tier.requiresPasscode ? (
                            <Lock className="h-3 w-3" />
                          ) : null}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Pill Passcode Input with Show/Hide Toggle */}
              <AnimatePresence initial={false} mode="wait">
                {needsPasscode ? (
                  <motion.div
                    key="passcode-field"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <label
                      htmlFor="rolePasscode"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Passcode
                    </label>
                    <div className="relative">
                      <input
                        id="rolePasscode"
                        type={showPasscode ? "text" : "password"}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoFocus
                        value={passcode}
                        onChange={(e) => {
                          setPasscode(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Enter passcode"
                        className="input-2026 min-h-[48px] w-full rounded-full px-5 pr-12 text-center font-mono text-base tracking-[0.26em] outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((prev) => !prev)}
                        aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
                        className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-white"
                      >
                        {showPasscode ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.p
                    key="public-note"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
                  >
                    Public Verifier requires no passcode. You can scan QR codes and verify batches freely.
                  </motion.p>
                )}
              </AnimatePresence>

              {/* Inline Error Feedback */}
              <AnimatePresence>
                {error ? (
                  <motion.p
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-xs font-medium text-rose-200"
                  >
                    {error}
                  </motion.p>
                ) : null}
              </AnimatePresence>

              {/* Action Buttons */}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[46px] flex-1 rounded-full border border-white/12 bg-white/[0.04] px-4 text-sm font-medium text-slate-200 transition hover:bg-white/10"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  disabled={submitting}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  {needsPasscode ? "Unlock" : "Continue"}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
