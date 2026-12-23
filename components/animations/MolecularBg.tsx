"use client";

import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tone: "indigo" | "sky" | "slate";
}

/**
 * Deep atmospheric slate-indigo (#0B1020) backdrop with soft aurora mesh glows
 * and low, refined constellation nodes running quietly behind the UI.
 */
export function MolecularBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const isSmall = width < 640;
    const count = isSmall ? 26 : 48;
    const linkDist = isSmall ? 115 : 155;
    const mouseDist = 175;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: (Math.random() - 0.5) * 0.24,
      radius: Math.random() * 1.1 + 1.2,
      tone: idx % 3 === 0 ? "sky" : idx % 3 === 1 ? "indigo" : "slate",
    }));

    const pointer = { x: -9999, y: -9999, active: false };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    let rafId = 0;

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      if (pointer.active) {
        const glow = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          200
        );
        glow.addColorStop(0, "rgba(99, 102, 241, 0.08)");
        glow.addColorStop(0.5, "rgba(56, 189, 248, 0.03)");
        glow.addColorStop(1, "rgba(11, 16, 32, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(pointer.x - 200, pointer.y - 200, 400, 400);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const alpha = (1 - dist / linkDist) * 0.14;
            ctx.strokeStyle =
              p.tone === "sky" || q.tone === "sky"
                ? `rgba(125, 211, 252, ${alpha.toFixed(3)})`
                : `rgba(129, 140, 248, ${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        if (pointer.active) {
          const mdx = p.x - pointer.x;
          const mdy = p.y - pointer.y;
          const mdist = Math.hypot(mdx, mdy);
          if (mdist < mouseDist) {
            const alpha = (1 - mdist / mouseDist) * 0.22;
            ctx.strokeStyle = `rgba(129, 140, 248, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        ctx.fillStyle =
          p.tone === "sky"
            ? "rgba(125, 211, 252, 0.34)"
            : p.tone === "indigo"
              ? "rgba(129, 140, 248, 0.32)"
              : "rgba(148, 163, 184, 0.22)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    renderFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0B1020]"
    >
      {/* Soft radial aurora / mesh glows */}
      <div className="absolute inset-0 bg-[radial-gradient(60%_48%_at_15%_8%,rgba(99,102,241,0.18),transparent_70%),radial-gradient(50%_42%_at_85%_14%,rgba(14,165,233,0.14),transparent_70%),radial-gradient(55%_44%_at_50%_96%,rgba(16,185,129,0.1),transparent_72%)]" />
      <canvas ref={canvasRef} className="block h-full w-full opacity-90" />
    </div>
  );
}
