"use client";

import { useEffect, useRef } from "react";

type NodeTone = "cyan" | "periwinkle" | "mint" | "slate";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  radius: number;
  tone: NodeTone;
  phase: number;
  pulseSpeed: number;
}

const NODE_COLORS: Record<NodeTone, [number, number, number]> = {
  cyan: [103, 232, 249], // ice-cyan
  periwinkle: [165, 180, 252], // soft periwinkle
  mint: [94, 234, 212], // mint-teal
  slate: [148, 197, 224], // soft slate-ice
};

function createParticle(width: number, height: number, idx: number): Particle {
  const angle = Math.random() * Math.PI * 2;
  const speed = 0.22 + Math.random() * 0.28;
  const baseVx = Math.cos(angle) * speed;
  const baseVy = Math.sin(angle) * speed;
  const tones: NodeTone[] = ["cyan", "periwinkle", "mint", "slate"];
  const tone = tones[idx % tones.length];

  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: baseVx,
    vy: baseVy,
    baseVx,
    baseVy,
    radius: tone === "slate" ? 1.3 + Math.random() * 0.9 : 1.7 + Math.random() * 1.4,
    tone,
    phase: Math.random() * Math.PI * 2,
    pulseSpeed: 0.012 + Math.random() * 0.016,
  };
}

/**
 * Global, DPR-aware interactive molecular constellation canvas.
 * Renders at fixed inset-0 z-0 behind transparent page shells and frosted glass panels.
 * Runs continuously at 60fps with soft pointer attraction/repulsion and luminous bonds.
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
    let particles: Particle[] = [];

    const getMetrics = (w: number) => {
      const isSmall = w < 640;
      return {
        count: isSmall ? 34 : 68,
        linkDist: isSmall ? 125 : 170,
        mouseDist: isSmall ? 165 : 220,
        repelDist: isSmall ? 95 : 135,
      };
    };

    let metrics = getMetrics(width);

    const syncParticleCount = () => {
      const target = metrics.count;
      if (particles.length < target) {
        const start = particles.length;
        for (let i = start; i < target; i++) {
          particles.push(createParticle(width, height, i));
        }
      } else if (particles.length > target) {
        particles = particles.slice(0, target);
      }
      // Keep existing nodes inside new bounds
      for (const p of particles) {
        if (p.x > width) p.x = Math.random() * width;
        if (p.y > height) p.y = Math.random() * height;
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      metrics = getMetrics(width);
      syncParticleCount();
    };

    resize();

    const pointer = {
      x: -9999,
      y: -9999,
      smoothX: -9999,
      smoothY: -9999,
      active: false,
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (!pointer.active) {
        pointer.smoothX = e.clientX;
        pointer.smoothY = e.clientY;
      }
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("blur", onPointerLeave);

    let rafId = 0;
    let tick = 0;

    const renderFrame = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      if (pointer.active) {
        pointer.smoothX += (pointer.x - pointer.smoothX) * 0.14;
        pointer.smoothY += (pointer.y - pointer.smoothY) * 0.14;

        const glowRadius = 250;
        const glow = ctx.createRadialGradient(
          pointer.smoothX,
          pointer.smoothY,
          0,
          pointer.smoothX,
          pointer.smoothY,
          glowRadius
        );
        glow.addColorStop(0, "rgba(103, 232, 249, 0.14)");
        glow.addColorStop(0.38, "rgba(165, 180, 252, 0.09)");
        glow.addColorStop(0.7, "rgba(94, 234, 212, 0.04)");
        glow.addColorStop(1, "rgba(11, 16, 32, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(
          pointer.smoothX - glowRadius,
          pointer.smoothY - glowRadius,
          glowRadius * 2,
          glowRadius * 2
        );
      }

      const { linkDist, mouseDist, repelDist } = metrics;

      // Update positions and soft pointer physics
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (pointer.active) {
          const dx = p.x - pointer.smoothX;
          const dy = p.y - pointer.smoothY;
          const dist = Math.hypot(dx, dy);

          if (dist > 0.01 && dist < repelDist) {
            const force = (1 - dist / repelDist) * 0.085;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        // Gently relax velocity back toward natural ambient drift
        p.vx += (p.baseVx - p.vx) * 0.02;
        p.vy += (p.baseVy - p.vy) * 0.02;

        // Clamp max velocity so nodes stay graceful
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > 1.8) {
          p.vx = (p.vx / speed) * 1.8;
          p.vy = (p.vy / speed) * 1.8;
        }

        p.x += p.vx;
        p.y += p.vy;

        // Smooth edge bounce
        if (p.x < 0) {
          p.x = 0;
          p.vx = Math.abs(p.vx);
          p.baseVx = Math.abs(p.baseVx);
        } else if (p.x > width) {
          p.x = width;
          p.vx = -Math.abs(p.vx);
          p.baseVx = -Math.abs(p.baseVx);
        }

        if (p.y < 0) {
          p.y = 0;
          p.vy = Math.abs(p.vy);
          p.baseVy = Math.abs(p.baseVy);
        } else if (p.y > height) {
          p.y = height;
          p.vy = -Math.abs(p.vy);
          p.baseVy = -Math.abs(p.baseVy);
        }
      }

      // Draw molecular bonds between nearby nodes
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= linkDist) continue;

          const baseFade = 1 - dist / linkDist;
          let boost = 0;
          if (pointer.active) {
            const mx = (p.x + q.x) * 0.5 - pointer.smoothX;
            const my = (p.y + q.y) * 0.5 - pointer.smoothY;
            const mdist = Math.hypot(mx, my);
            if (mdist < mouseDist) {
              boost = (1 - mdist / mouseDist) * 0.22;
            }
          }

          const alpha = Math.min(0.55, baseFade * 0.32 + boost);
          const hasMint = p.tone === "mint" || q.tone === "mint";
          const hasCyan = p.tone === "cyan" || q.tone === "cyan";

          ctx.strokeStyle = hasMint
            ? `rgba(94, 234, 212, ${(alpha * 0.94).toFixed(3)})`
            : hasCyan
              ? `rgba(103, 232, 249, ${alpha.toFixed(3)})`
              : `rgba(165, 180, 252, ${(alpha * 0.9).toFixed(3)})`;
          ctx.lineWidth = boost > 0.04 ? 1.15 : 0.85;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }

      // Draw pointer tether bonds and luminous nodes
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const [r, g, b] = NODE_COLORS[p.tone];
        const pulse = 0.85 + Math.sin(tick * p.pulseSpeed + p.phase) * 0.15;

        let pointerBoost = 0;
        if (pointer.active) {
          const mdx = p.x - pointer.smoothX;
          const mdy = p.y - pointer.smoothY;
          const mdist = Math.hypot(mdx, mdy);
          if (mdist < mouseDist) {
            const mfade = 1 - mdist / mouseDist;
            pointerBoost = mfade;

            ctx.strokeStyle = `rgba(103, 232, 249, ${(mfade * 0.48).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.smoothX, pointer.smoothY);
            ctx.stroke();
          }
        }

        const glowAlpha = Math.min(0.32, (0.14 + pointerBoost * 0.2) * pulse);
        const haloRadius = p.radius * (3.1 + pointerBoost * 1.4);

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${glowAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        const coreAlpha = Math.min(
          0.95,
          ((p.tone === "slate" ? 0.5 : 0.72) + pointerBoost * 0.28) * pulse
        );
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${coreAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * (1 + pointerBoost * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
