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
  activeClass: string;
  iconClass: string;
}> = [
  {
    key: "ADMIN",
    title: "Admin",
    description: "Manufacture, recall, transfer & verify batches",
    requiresPasscode: true,
    icon: Factory,
    activeClass: "border-[#3E6AE1] bg-[#3E6AE1]/[0.05]",
    iconClass: "bg-slate-900 text-white",
  },
  {
    key: "SUPPLY_CHAIN",
    title: "Supply",
    description: "Transfer custody & verify shipments",
    requiresPasscode: true,
    icon: Truck,
    activeClass: "border-[#3E6AE1] bg-[#3E6AE1]/[0.05]",
    iconClass: "bg-[#3E6AE1] text-white",
  },
  {
    key: "VERIFIER",
    title: "Public",
    description: "Verify & scan authenticity — always open",
    requiresPasscode: false,
    icon: ScanLine,
    activeClass: "border-emerald-600 bg-emerald-50",
    iconClass: "bg-emerald-600 text-white",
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <motion.div
            key="passcode-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="passcode-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 14, filter: "blur(6px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.97, y: 8, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md border border-slate-200 bg-white p-6 shadow-2xl sm:p-7"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-[4px] bg-slate-900 text-white">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2
                    id="passcode-modal-title"
                    className="text-lg font-semibold tracking-tight text-slate-900"
                  >
                    Role Access
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enter your passcode to unlock chain actions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close role access modal"
                className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {/* Interactive Tier Selector Cards */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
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
                        whileTap={{ scale: 0.99 }}
                        onClick={() => {
                          setSelectedTier(tier.key);
                          setError(null);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-[4px] border p-3.5 text-left transition ${
                          isSelected
                            ? tier.activeClass
                            : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] ${tier.iconClass}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                              {tier.title}
                              {!tier.requiresPasscode ? (
                                <span className="rounded-[3px] bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                                  Open
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {tier.description}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? "border-transparent bg-slate-900 text-white"
                              : "border-slate-300 text-slate-400"
                          }`}
                        >
                          {isSelected ? (
                            <Check className="h-3 w-3" />
                          ) : tier.requiresPasscode ? (
                            <Lock className="h-2.5 w-2.5" />
                          ) : null}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Passcode Input with Show/Hide Toggle */}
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
                      className="mb-1.5 block text-xs font-medium text-slate-700"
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
                        className="input-editorial min-h-[46px] w-full rounded-[4px] px-4 pr-11 text-center font-mono text-base tracking-[0.26em] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((prev) => !prev)}
                        aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
                        className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[4px] text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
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
                    className="rounded-[4px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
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
                    className="rounded-[4px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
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
                  className="min-h-[44px] flex-1 rounded-[4px] border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  disabled={submitting}
                  whileTap={{ scale: 0.98 }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[4px] bg-[#3E6AE1] px-4 text-sm font-medium text-white transition hover:bg-[#3459C7] disabled:opacity-60"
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
