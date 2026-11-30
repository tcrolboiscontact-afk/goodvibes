import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../lib/motion.js';

const COLORS = ['#fbbf24', '#8b7dff', '#f472b6', '#34d399', '#60a5fa', '#f8fafc'];

/** Confettis légers sur canvas (aucune bibliothèque). Rien si les animations sont réduites. */
export function Confetti({ durationMs = 4000, count = 160 }: { durationMs?: number; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || prefersReducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    const W = () => canvas.width;
    const H = () => canvas.height;
    const parts = Array.from({ length: count }, () => ({
      x: Math.random() * W(),
      y: -Math.random() * H() * 0.5,
      vx: (Math.random() - 0.5) * 2 * dpr,
      vy: (2 + Math.random() * 3) * dpr,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.2,
      s: (5 + Math.random() * 6) * dpr,
      c: COLORS[Math.floor(Math.random() * COLORS.length)]!,
    }));
    const t0 = performance.now();
    let raf = 0;
    const frame = (t: number) => {
      const elapsed = t - t0;
      ctx.clearRect(0, 0, W(), H());
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - durationMs + 800) / 800);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      if (elapsed < durationMs) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W(), H());
    };
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [durationMs, count]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
}
