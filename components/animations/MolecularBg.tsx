"use client";

import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tone: "blue" | "teal" | "slate";
  alpha: number;
}

/**
 * Soft porcelain (#F4F6FA) canvas with subtle ambient indigo/sky radial meshes
 * and delicate drifting slate-blue/teal constellation nodes (z-0).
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
    const count = isSmall ? 30 : 56;
    const linkDist = isSmall ? 115 : 158;
    const mouseDist = 185;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const tone: Particle["tone"] =
        idx % 3 === 0 ? "teal" : idx % 3 === 1 ? "blue" : "slate";
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        radius: tone === "slate" ? Math.random() * 1.1 + 1.3 : Math.random() * 1.3 + 1.6,
        tone,
        alpha: tone === "slate" ? 0.34 : 0.42,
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

      if (pointer.active) {
        const glow = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          210
        );
        glow.addColorStop(0, "rgba(37, 99, 235, 0.08)");
        glow.addColorStop(0.5, "rgba(13, 148, 136, 0.04)");
        glow.addColorStop(1, "rgba(37, 99, 235, 0)");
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
            const pull = (1 - dist / mouseDist) * 0.014;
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
            const alpha = strength * 0.18;
            ctx.strokeStyle =
              p.tone === "teal" || q.tone === "teal"
                ? `rgba(13, 148, 136, ${alpha.toFixed(3)})`
                : `rgba(59, 130, 246, ${(alpha * 0.92).toFixed(3)})`;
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
            const alpha = (1 - mdist / mouseDist) * 0.24;
            ctx.strokeStyle = `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        if (p.tone !== "slate") {
          ctx.fillStyle =
            p.tone === "teal"
              ? "rgba(13, 148, 136, 0.12)"
              : "rgba(37, 99, 235, 0.1)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.3, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle =
          p.tone === "teal"
            ? `rgba(13, 148, 136, ${p.alpha})`
            : p.tone === "blue"
              ? `rgba(37, 99, 235, ${p.alpha})`
              : `rgba(100, 116, 139, ${p.alpha})`;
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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F4F6FA]"
    >
      {/* Subtle ambient indigo/sky radial meshes */}
      <div className="absolute inset-0 bg-[radial-gradient(58%_48%_at_12%_10%,rgba(59,130,246,0.09),transparent_70%),radial-gradient(50%_44%_at_88%_16%,rgba(14,165,233,0.08),transparent_70%),radial-gradient(55%_42%_at_50%_95%,rgba(13,148,136,0.07),transparent_72%)]" />
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
