import { findPodium, rarityRank, type PodiumCosmetic } from '@musicover/shared';
import { useEffect, useRef, type CSSProperties } from 'react';
import { prefersReducedMotion } from '../../lib/motion.js';
import { assetUrl } from '../../lib/shop.js';
import { colorVars } from './Banner.js';

/**
 * Animations de podium (boutique). Occupe son parent (`absolute inset-0`), derrière le contenu qui suit. Un seul canvas, une seule boucle requestAnimationFrame qui
 * s'arrête d'elle-même, un nombre de particules plafonné (réduit sur les appareils modestes) et,
 * pour les plus rares, quelques calques CSS en transform/opacity. Rien si « réduire les animations ».
 */

type Step = (ctx: CanvasRenderingContext2D, W: number, H: number, dt: number, t: number) => void;
interface Sprite {
  img: CanvasImageSource | null;
  size: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!;

/** Facteur de charge : moitié moins de particules sur les petits processeurs. */
function budget(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  return cores <= 4 ? 0.5 : 1;
}

/** Pré-rend un emoji (ou charge une image) une seule fois : dessiner une image est bien moins cher que du texte. */
function makeSprite(p: PodiumCosmetic, dpr: number): Sprite {
  const size = Math.round(34 * dpr);
  if (p.asset) {
    const img = new Image();
    img.decoding = 'async';
    img.src = assetUrl(p.asset);
    return { img, size };
  }
  if (!p.glyph) return { img: null, size };
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return { img: null, size };
  g.font = `${Math.round(size * 0.8)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String.fromCodePoint(...p.glyph), size / 2, size / 2 + size * 0.04);
  return { img: c, size };
}

function confetti(colors: string[], n: number, W: number, H: number, dpr: number): Step {
  const ps = Array.from({ length: n }, () => ({
    x: Math.random() * W,
    y: -Math.random() * H * 0.6,
    vx: rand(-1, 1) * dpr,
    vy: rand(2, 5) * dpr,
    r: Math.random() * 6,
    vr: rand(-0.15, 0.15),
    s: rand(5, 11) * dpr,
    c: pick(colors),
  }));
  return (ctx) => {
    for (const p of ps) {
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      if (p.y > H + 20) p.y = -20;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
  };
}

function rain(sprite: Sprite, n: number, W: number, H: number, dpr: number, shards = false): Step {
  const ps = Array.from({ length: n }, () => ({
    x: Math.random() * W,
    y: -Math.random() * H,
    vy: rand(2.5, 6) * dpr,
    sway: rand(0, Math.PI * 2),
    r: rand(-0.5, 0.5),
    vr: rand(-0.04, 0.04),
    k: rand(0.6, 1.2),
  }));
  return (ctx, _W, _H, _dt, t) => {
    for (const p of ps) {
      p.y += p.vy;
      p.r += p.vr;
      if (p.y > H + 40) p.y = -40;
      const x = p.x + Math.sin(t / 600 + p.sway) * 12 * dpr;
      const s = sprite.size * p.k;
      ctx.save();
      ctx.translate(x, p.y);
      ctx.rotate(p.r);
      if (sprite.img && (!(sprite.img instanceof HTMLImageElement) || sprite.img.complete)) ctx.drawImage(sprite.img, -s / 2, -s / 2, s, s);
      else if (shards) {
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(0, -s / 3);
        ctx.lineTo(s / 5, 0);
        ctx.lineTo(0, s / 3);
        ctx.lineTo(-s / 5, 0);
        ctx.fill();
      }
      ctx.restore();
    }
  };
}

function balloons(colors: string[], n: number, W: number, H: number, dpr: number): Step {
  const ps = Array.from({ length: n }, () => ({
    x: Math.random() * W,
    y: H + rand(0, H * 0.8),
    vy: rand(1.2, 2.6) * dpr,
    sway: rand(0, 6),
    r: rand(18, 30) * dpr,
    c: pick(colors),
  }));
  return (ctx, _W, _H, _dt, t) => {
    for (const p of ps) {
      p.y -= p.vy;
      if (p.y < -p.r * 4) p.y = H + p.r * 2;
      const x = p.x + Math.sin(t / 900 + p.sway) * 16 * dpr;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.moveTo(x, p.y + p.r * 1.2);
      ctx.quadraticCurveTo(x + 6 * dpr, p.y + p.r * 2, x, p.y + p.r * 2.8);
      ctx.stroke();
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.ellipse(x, p.y, p.r * 0.85, p.r * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(x - p.r * 0.3, p.y - p.r * 0.4, p.r * 0.18, p.r * 0.3, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  c: string;
  /** Gravité propre (saule : tombe en traînant). */
  g: number;
  /** Crépite en fin de vie (petites étincelles blanches). */
  crackle: boolean;
}

/**
 * Feu d'artifice : bouquets variés (double anneau, saule qui retombe, crépitant), traînées
 * courtes et scintillement. Étincelles plafonnées pour rester fluide.
 */
function fireworks(colors: string[], scale: number, W: number, H: number, dpr: number): Step {
  const sparks: Spark[] = [];
  const rockets: Array<{ x: number; y: number; vy: number; top: number; c: string; c2: string }> = [];
  const MAX = Math.round(900 * scale);
  let next = 0;
  const perBurst = Math.round(80 * scale);
  const burst = (x: number, y: number, c: string, c2: string) => {
    const kind = pick(['ring', 'willow', 'crackle'] as const);
    for (let k = 0; k < perBurst && sparks.length < MAX; k++) {
      const a = (k / perBurst) * Math.PI * 2 + rand(-0.04, 0.04);
      const outer = kind === 'ring' && k % 2 === 0;
      const v = (kind === 'ring' ? (outer ? 6.5 : 3.5) : rand(2, 7)) * dpr;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        max: kind === 'willow' ? rand(1800, 2600) : rand(1000, 1600),
        c: outer ? c2 : c,
        g: (kind === 'willow' ? 0.09 : 0.05) * dpr,
        crackle: kind === 'crackle',
      });
    }
  };
  return (ctx, _W, _H, dt, t) => {
    if (t > next && rockets.length < 5) {
      rockets.push({ x: rand(0.12, 0.88) * W, y: H, vy: -rand(10, 14) * dpr, top: rand(0.12, 0.42) * H, c: pick(colors), c2: pick(colors) });
      next = t + rand(220, 420);
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]!;
      r.y += r.vy;
      ctx.fillStyle = '#fff7d6';
      ctx.fillRect(r.x - dpr, r.y, 2 * dpr, 10 * dpr);
      if (r.y <= r.top) {
        rockets.splice(i, 1);
        burst(r.x, r.y, r.c, r.c2);
      }
    }
    ctx.lineWidth = 2 * dpr;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!;
      s.life += dt;
      if (s.life > s.max) {
        if (s.crackle && sparks.length < MAX) {
          for (let k = 0; k < 3; k++) {
            sparks.push({ x: s.x, y: s.y, vx: rand(-2, 2) * dpr, vy: rand(-2, 2) * dpr, life: 0, max: 260, c: '#ffffff', g: 0, crackle: false });
          }
        }
        sparks.splice(i, 1);
        continue;
      }
      const px = s.x;
      const py = s.y;
      s.vx *= 0.982;
      s.vy = s.vy * 0.982 + s.g;
      s.x += s.vx;
      s.y += s.vy;
      const k = s.life / s.max;
      // Scintillement en fin de vie.
      ctx.globalAlpha = Math.max(0, 1 - k) * (k > 0.6 && Math.random() < 0.3 ? 0.3 : 1);
      ctx.strokeStyle = s.c;
      ctx.beginPath();
      ctx.moveTo(px - s.vx * 2, py - s.vy * 2);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
}

function lightning(colors: string[], scale: number, W: number, H: number, dpr: number): Step {
  const drops = Array.from({ length: Math.round(140 * scale) }, () => ({ x: Math.random() * W, y: Math.random() * H, v: rand(10, 16) * dpr }));
  let bolt: { pts: Array<[number, number]>; born: number } | null = null;
  let branch: Array<[number, number]> = [];
  let next = 300;
  return (ctx, _W, _H, _dt, t) => {
    ctx.strokeStyle = 'rgba(186,230,253,0.35)';
    ctx.lineWidth = dpr;
    ctx.beginPath();
    for (const d of drops) {
      d.y += d.v;
      d.x -= d.v * 0.15;
      if (d.y > H) {
        d.y = -20;
        d.x = Math.random() * W * 1.2;
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + 2 * dpr, d.y - 12 * dpr);
    }
    ctx.stroke();
    if (t > next) {
      const pts: Array<[number, number]> = [];
      let x = rand(0.2, 0.8) * W;
      for (let y = 0; y < H * rand(0.55, 0.9); y += 24 * dpr) {
        pts.push([x, y]);
        x += rand(-30, 30) * dpr;
      }
      // Une branche part d'un point au hasard du tronc.
      const from = pts[Math.floor(rand(0.3, 0.7) * pts.length)];
      if (from) {
        let [bx, by] = from;
        const dir = Math.random() < 0.5 ? -1 : 1;
        branch = [[bx, by]];
        for (let k = 0; k < 6; k++) {
          bx += dir * rand(10, 26) * dpr;
          by += rand(14, 26) * dpr;
          branch.push([bx, by]);
        }
      }
      bolt = { pts, born: t };
      next = t + rand(700, 1300);
    }
    if (bolt) {
      const age = t - bolt.born;
      if (age > 280) bolt = null;
      else {
        const a = 1 - age / 280;
        for (const [w, c] of [
          [10 * dpr, colors[2] ?? '#6366f1'],
          [3 * dpr, colors[0] ?? '#fff'],
        ] as const) {
          ctx.globalAlpha = w > 5 * dpr ? a * 0.35 : a;
          ctx.strokeStyle = c;
          ctx.lineWidth = w;
          ctx.beginPath();
          bolt.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          branch.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
  };
}

function supernova(colors: string[], scale: number, W: number, H: number, dpr: number): Step {
  const cx = W / 2;
  const cy = H * 0.42;
  const n = Math.round(160 * scale);
  const shards = Array.from({ length: n }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = rand(4, 16) * dpr;
    return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: rand(-0.2, 0.2), s: rand(4, 10) * dpr, c: pick(colors), tw: rand(0, 6) };
  });
  return (ctx, _W, _H, _dt, t) => {
    for (const p of shards) {
      p.vx *= 0.97;
      p.vy = p.vy * 0.97 + (t > 900 ? 0.09 * dpr : 0);
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      if (p.y > H + 30) {
        p.y = -20;
        p.x = Math.random() * W;
        p.vx = rand(-0.5, 0.5) * dpr;
        p.vy = rand(1, 3) * dpr;
      }
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t / 120 + p.tw);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.moveTo(0, -p.s);
      ctx.lineTo(p.s * 0.6, 0);
      ctx.lineTo(0, p.s);
      ctx.lineTo(-p.s * 0.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
}

/**
 * Pluie de cartes (mode en ligne) : des cartes tombent en se retournant (largeur = cos de l'angle,
 * recto coloré, verso sombre avec un disque). Les plus rares partent d'une explosion au centre.
 */
function cards(colors: string[], n: number, burst: boolean, W: number, H: number, dpr: number): Step {
  const ps = Array.from({ length: n }, (_, i) => {
    const fromCenter = burst && i < n * 0.45;
    const a = Math.random() * Math.PI * 2;
    const v = rand(5, 13) * dpr;
    return {
      x: fromCenter ? W / 2 : Math.random() * W,
      y: fromCenter ? H * 0.42 : -Math.random() * H * 0.9 - 30 * dpr,
      vx: fromCenter ? Math.cos(a) * v : rand(-0.6, 0.6) * dpr,
      vy: fromCenter ? Math.sin(a) * v : rand(2.2, 4.6) * dpr,
      flip: rand(0, Math.PI * 2),
      vf: rand(0.05, 0.12),
      r: rand(-0.4, 0.4),
      vr: rand(-0.03, 0.03),
      w: rand(22, 34) * dpr,
      c: pick(colors),
      sway: rand(0, 6),
    };
  });
  return (ctx, _W, _H, _dt, t) => {
    for (const p of ps) {
      // Après l'explosion, freinage puis chute normale.
      p.vx *= 0.985;
      p.vy = Math.min(p.vy * 0.985 + 0.12 * dpr, 5 * dpr);
      p.x += p.vx + Math.sin(t / 700 + p.sway) * 0.4 * dpr;
      p.y += p.vy;
      p.flip += p.vf;
      p.r += p.vr;
      if (p.y > H + 60 * dpr) {
        p.y = -50 * dpr;
        p.x = Math.random() * W;
        p.vx = rand(-0.6, 0.6) * dpr;
        p.vy = rand(2.2, 4.6) * dpr;
      }
      const cos = Math.cos(p.flip);
      const w = p.w * Math.max(0.08, Math.abs(cos));
      const h = p.w * 1.4;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      const front = cos > 0;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-w / 2 - dpr, -h / 2 - dpr, w + 2 * dpr, h + 2 * dpr);
      ctx.fillStyle = front ? p.c : '#1e1b2e';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      if (front) {
        // Pochette stylisée : bandeau clair en haut.
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(-w / 2, -h / 2, w, h * 0.55);
      } else if (w > 6 * dpr) {
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.ellipse(0, 0, w * 0.3, h * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };
}

interface Props {
  podiumKey: string | null | undefined;
  /** Durée de la boucle de particules (ms). */
  durationMs?: number;
  /** Petit cadre (aperçu de boutique) : moitié moins de particules. */
  contained?: boolean;
}

export function PodiumEffect({ podiumKey, durationMs = 6500, contained = false }: Props) {
  const p = findPodium(podiumKey);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !p || prefersReducedMotion()) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    el.width = Math.max(1, Math.round(el.clientWidth * dpr));
    el.height = Math.max(1, Math.round(el.clientHeight * dpr));
    const W = el.width;
    const H = el.height;
    // Moins de particules dans un petit cadre et sur les appareils modestes.
    const scale = budget() * (contained ? 0.5 : 1);
    const colors = p.colors?.length ? p.colors : ['#fbbf24', '#f472b6', '#60a5fa', '#34d399'];
    const sprite = makeSprite(p, dpr);
    const step: Step =
      p.preset === 'confetti'
        ? confetti(colors, Math.round(150 * scale), W, H, dpr)
        : p.preset === 'rain'
          ? rain(sprite, Math.round(55 * scale), W, H, dpr)
          : p.preset === 'balloons'
            ? balloons(colors, Math.round(22 * scale), W, H, dpr)
            : p.preset === 'fireworks'
              ? fireworks(colors, scale, W, H, dpr)
              : p.preset === 'lightning'
                ? lightning(colors, scale, W, H, dpr)
                : p.preset === 'cards'
                  ? cards(colors, Math.round([30, 30, 45, 70, 90][rarityRank(p.rarity)]! * scale), rarityRank(p.rarity) >= 3, W, H, dpr)
                  : supernova(colors, scale, W, H, dpr);

    const t0 = performance.now();
    let last = t0;
    let raf = 0;
    const frame = (now: number) => {
      const t = now - t0;
      const dt = Math.min(50, now - last);
      last = now;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      const fade = Math.max(0, Math.min(1, (durationMs - t) / 800));
      ctx.save();
      ctx.globalAlpha = fade;
      step(ctx, W, H, dt, t);
      ctx.restore();
      if (t < durationMs) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [p, durationMs, contained]);

  if (!p) return null;
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden mc-podium mc-podium-${p.preset}`}
      style={{ ...colorVars(p.colors), '--fx-ms': `${durationMs}ms` } as CSSProperties}
    >
      {/* Épique et plus : faisceaux de lumière qui balaient ; légendaire : ciel d'orage et éclair. */}
      {rarityRank(p.rarity) >= 2 && p.preset !== 'supernova' && (
        <>
          <span className="mc-p-beam mc-p-beam-l" />
          <span className="mc-p-beam mc-p-beam-r" />
        </>
      )}
      {p.preset === 'lightning' && (
        <>
          <span className="mc-p-clouds" />
          <span className="mc-p-flash" />
        </>
      )}
      {p.preset === 'cards' && rarityRank(p.rarity) >= 3 && (
        <>
          <span className="mc-p-core" />
          <span className="mc-p-wave mc-p-wave-1" />
        </>
      )}
      {p.preset === 'supernova' && (
        <>
          <span className="mc-p-rays" />
          <span className="mc-p-core" />
          <span className="mc-p-wave mc-p-wave-1" />
          <span className="mc-p-wave mc-p-wave-2" />
          <span className="mc-p-wave mc-p-wave-3" />
        </>
      )}
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

export default PodiumEffect;
