"use client";

import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isCyan: boolean;
  alpha: number;
}

/**
 * Fixed <canvas> molecular constellation background rendered at z-0
 * so it is never buried behind an opaque html/body background.
 * Always drifts gently across the #050810 obsidian canvas with cyan (#00E5FF)
 * nodes (~45–55% opacity), connecting lines (~20–25% opacity), and a subtle
 * radial cyan cursor proximity glow.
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
    const count = isSmall ? 34 : 62;
    const linkDist = isSmall ? 120 : 160;
    const mouseDist = 190;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const isCyan = idx % 2 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.36,
        vy: (Math.random() - 0.5) * 0.36,
        radius: isCyan ? Math.random() * 1.4 + 1.5 : Math.random() * 1.1 + 1.2,
        isCyan,
        alpha: isCyan
          ? 0.45 + Math.random() * 0.12
          : 0.34 + Math.random() * 0.14,
      };
    });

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

      // Subtle radial cyan glow following pointer proximity
      if (pointer.active) {
        const glow = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          220
        );
        glow.addColorStop(0, "rgba(0, 229, 255, 0.11)");
        glow.addColorStop(0.45, "rgba(0, 229, 255, 0.04)");
        glow.addColorStop(1, "rgba(0, 229, 255, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(pointer.x - 220, pointer.y - 220, 440, 440);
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
            const pull = (1 - dist / mouseDist) * 0.018;
            p.x += dx * pull;
            p.y += dy * pull;
          }
        }

        // Faint connecting lines (~20–25% opacity at close distance)
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const strength = 1 - dist / linkDist;
            const alpha = strength * 0.25;
            ctx.strokeStyle =
              p.isCyan || q.isCyan
                ? `rgba(0, 229, 255, ${alpha.toFixed(3)})`
                : `rgba(148, 163, 184, ${(alpha * 0.78).toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        // Cursor proximity links
        if (pointer.active) {
          const mdx = p.x - pointer.x;
          const mdy = p.y - pointer.y;
          const mdist = Math.hypot(mdx, mdy);
          if (mdist < mouseDist) {
            const alpha = (1 - mdist / mouseDist) * 0.34;
            ctx.strokeStyle = `rgba(0, 229, 255, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        // Node halo for cyan dots + crisp core
        if (p.isCyan) {
          ctx.fillStyle = "rgba(0, 229, 255, 0.14)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = p.isCyan
          ? `rgba(0, 229, 255, ${p.alpha.toFixed(3)})`
          : `rgba(148, 163, 184, ${p.alpha.toFixed(3)})`;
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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050810]"
    >
      {/* Subtle clinical radial light pool */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_-5%,rgba(0,229,255,0.11),transparent_72%)]" />
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
