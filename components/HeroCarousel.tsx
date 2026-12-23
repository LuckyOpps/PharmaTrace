"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  ScanLine,
} from "lucide-react";
import { getExplorerContractUrl } from "@/lib/contract";

interface HeroSlide {
  id: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  primaryLabel: string;
  secondaryLabel: string;
  secondaryKind: "scanner" | "proof";
  scrim: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "verify",
    eyebrow: "PT-2026-0001 · Ethereum Sepolia",
    headline: "Verify Every Dose On-Chain",
    subtitle:
      "Instant QR authenticity checks with zero wallet popups and immutable post-dispense clone detection.",
    primaryLabel: "Simulate QR Scan",
    secondaryLabel: "Open Scanner",
    secondaryKind: "scanner",
    scrim:
      "radial-gradient(65% 55% at 50% 42%, rgba(11,16,32,0.18), rgba(11,16,32,0.68))",
  },
  {
    id: "custody",
    eyebrow: "Chain of Custody · Immutable Ledger",
    headline: "From Manufacturer to Patient",
    subtitle:
      "Every handover is cryptographically recorded forward through distribution and permanently locked at Dispensed.",
    primaryLabel: "Simulate QR Scan",
    secondaryLabel: "Open Scanner",
    secondaryKind: "scanner",
    scrim:
      "radial-gradient(65% 55% at 50% 42%, rgba(15,23,42,0.16), rgba(11,16,32,0.72))",
  },
  {
    id: "recall",
    eyebrow: "Recall Protection · Live Alerts",
    headline: "Instant Recall & Alert Detection",
    subtitle:
      "Surface regulator recalls and duplicate post-dispense scans immediately across pharmacies and patients.",
    primaryLabel: "Simulate QR Scan",
    secondaryLabel: "View On-Chain Proof",
    secondaryKind: "proof",
    scrim:
      "radial-gradient(65% 55% at 50% 42%, rgba(30,27,46,0.2), rgba(11,16,32,0.74))",
  },
];

interface HeroCarouselProps {
  simulating: boolean;
  configured: boolean;
  onSimulateScan: () => void;
  onOpenScanner: () => void;
}

export function HeroCarousel({
  simulating,
  configured,
  onSimulateScan,
  onOpenScanner,
}: HeroCarouselProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = HERO_SLIDES[index];

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  return (
    <section
      aria-label="PharmaTrace highlights"
      className="relative flex min-h-[78vh] w-full flex-col justify-between overflow-hidden px-4 pb-16 pt-20 sm:px-8 sm:pb-20 sm:pt-24"
    >
      {/* Subtle dark architectural scrim blending with global MolecularBg */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{ background: current.scrim }}
      />

      {/* Soft slow-drifting aurora washes (low opacity 0.10–0.18) */}
      <div
        aria-hidden="true"
        className="aurora-drift-a pointer-events-none absolute -left-24 -top-20 h-[440px] w-[540px] rounded-full bg-[radial-gradient(circle,rgba(79,70,229,0.18)_0%,rgba(139,92,246,0.11)_45%,transparent_72%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="aurora-drift-b pointer-events-none absolute -right-20 top-10 h-[420px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.16)_0%,rgba(94,234,212,0.08)_48%,transparent_72%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="aurora-drift-c pointer-events-none absolute -bottom-24 left-1/3 h-[340px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(244,63,94,0.10)_0%,rgba(245,158,11,0.10)_42%,rgba(139,92,246,0.08)_64%,transparent_78%)] blur-2xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0B1020]/70 to-transparent"
      />

      {/* Top spacer to keep headline centered vertically */}
      <div className="h-4" aria-hidden="true" />

      {/* Centered Hero Copy & Dual CTAs */}
      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 16, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center"
          >
            <p className="mb-4 inline-flex items-center rounded-full bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-emerald-400/50 p-[1px]">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#0B1020]/70 px-3.5 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-cyan-100 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {current.eyebrow}
              </span>
            </p>
            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight text-white md:text-6xl">
              {current.headline}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200/90 md:text-base">
              {current.subtitle}
            </p>

            <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={simulating || !configured}
                onClick={onSimulateScan}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[4px] bg-[#3E6AE1] px-8 text-sm font-medium text-white shadow-sm transition hover:bg-[#3459C7] disabled:opacity-60 sm:w-auto sm:min-w-[216px]"
              >
                <ScanLine className="h-4 w-4" />
                {simulating ? "Scanning Sepolia..." : current.primaryLabel}
              </motion.button>

              {current.secondaryKind === "proof" ? (
                <a
                  href={getExplorerContractUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[4px] bg-white px-8 text-sm font-medium text-slate-900 shadow-sm transition hover:bg-slate-100 sm:w-auto sm:min-w-[216px]"
                >
                  {current.secondaryLabel}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={onOpenScanner}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[4px] bg-white px-8 text-sm font-medium text-slate-900 shadow-sm transition hover:bg-slate-100 sm:w-auto sm:min-w-[216px]"
                >
                  {current.secondaryLabel}
                </motion.button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Left / Right Carousel Arrows */}
      <button
        type="button"
        onClick={handlePrev}
        aria-label="Previous slide"
        className="absolute left-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[4px] border border-white/20 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 sm:left-6 sm:flex"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={handleNext}
        aria-label="Next slide"
        className="absolute right-3 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[4px] border border-white/20 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 sm:right-6 sm:flex"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Bottom Dots + Pause Toggle */}
      <div className="relative z-10 flex items-center justify-center gap-4 pt-8">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous slide"
          className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-white/20 bg-white/10 text-white transition hover:bg-white/20 sm:hidden"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2" role="tablist" aria-label="Slide selector">
          {HERO_SLIDES.map((slide, idx) => {
            const isActive = idx === index;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Slide ${idx + 1}: ${slide.headline}`}
                onClick={() => setIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  isActive
                    ? "w-7 bg-white"
                    : "w-2 bg-white/40 hover:bg-white/70"
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPaused((prev) => !prev)}
          aria-label={paused ? "Resume carousel" : "Pause carousel"}
          className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-white/20 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20"
        >
          {paused ? (
            <Play className="h-3.5 w-3.5" />
          ) : (
            <Pause className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Next slide"
          className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-white/20 bg-white/10 text-white transition hover:bg-white/20 sm:hidden"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
