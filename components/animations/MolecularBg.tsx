"use client";

import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tone: "ice" | "aqua" | "silver";
  diamond: boolean;
}

/**
 * Y2K pearlescent ice-blue / silver geometric constellation canvas (z-0).
 * Runs continuously behind the frosted-acrylic OS windows.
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
    const count = isSmall ? 30 : 58;
    const linkDist = isSmall ? 120 : 165;
    const mouseDist = 195;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      radius: Math.random() * 1.4 + 1.8,
      tone: idx % 3 === 0 ? "aqua" : idx % 3 === 1 ? "ice" : "silver",
      diamond: idx % 4 === 0,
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
          210
        );
        glow.addColorStop(0, "rgba(255, 255, 255, 0.55)");
        glow.addColorStop(0.45, "rgba(6, 182, 212, 0.08)");
        glow.addColorStop(1, "rgba(59, 130, 246, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(pointer.x - 210, pointer.y - 210, 420, 420);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        if (pointer.active) {
          const dx = pointer.x - p.x;
          const dy = pointer.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < mouseDist) {
            const pull = (1 - dist / mouseDist) * 0.015;
            p.x += dx * pull;
            p.y += dy * pull;
          }
        }

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const strength = 1 - dist / linkDist;
            const alpha = strength * 0.28;
            ctx.strokeStyle =
              p.tone === "aqua" || q.tone === "aqua"
                ? `rgba(14, 165, 233, ${alpha.toFixed(3)})`
                : `rgba(100, 116, 139, ${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = 0.9;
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
            const alpha = (1 - mdist / mouseDist) * 0.36;
            ctx.strokeStyle = `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        // Pearlescent halo
        ctx.fillStyle =
          p.tone === "aqua"
            ? "rgba(255, 255, 255, 0.55)"
            : "rgba(224, 242, 254, 0.45)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Geometric diamond or circle node
        ctx.fillStyle =
          p.tone === "aqua"
            ? "rgba(6, 182, 212, 0.62)"
            : p.tone === "ice"
              ? "rgba(59, 130, 246, 0.52)"
              : "rgba(148, 163, 184, 0.58)";

        if (p.diamond) {
          const r = p.radius * 1.15;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - r);
          ctx.lineTo(p.x + r, p.y);
          ctx.lineTo(p.x, p.y + r);
          ctx.lineTo(p.x - r, p.y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[linear-gradient(145deg,#E8F0FA_0%,#D2E1F4_52%,#EAF3F6_100%)]"
    >
      {/* Soft radial pearl glows */}
      <div className="absolute inset-0 bg-[radial-gradient(55%_42%_at_16%_14%,rgba(255,255,255,0.75),transparent_70%),radial-gradient(48%_40%_at_86%_18%,rgba(186,230,253,0.55),transparent_70%),radial-gradient(52%_44%_at_52%_92%,rgba(255,255,255,0.68),transparent_72%)]" />
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
