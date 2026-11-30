import { useEffect, useState } from 'react';

/** Temps restant (ms) jusqu'à une échéance serveur, corrigé du décalage d'horloge. */
export function useRemaining(deadlineAt: string | null, clockOffset: number, frozenMs: number | null = null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadlineAt) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [deadlineAt]);
  if (frozenMs !== null) return frozenMs;
  if (!deadlineAt) return null;
  return Math.max(0, Date.parse(deadlineAt) - (now + clockOffset));
}

interface Props {
  deadlineAt: string | null;
  clockOffset: number;
  totalMs: number;
  label: string;
  frozenMs?: number | null;
  /** Diamètre en pixels (64 par défaut). */
  size?: number;
}

/** Compte à rebours visuel (anneau + secondes). Le serveur reste maître de l'échéance réelle. */
export function Countdown({ deadlineAt, clockOffset, totalMs, label, frozenMs = null, size = 64 }: Props) {
  const remaining = useRemaining(deadlineAt, clockOffset, frozenMs);
  if (remaining === null) return null;
  const seconds = Math.ceil(remaining / 1000);
  const ratio = totalMs > 0 ? Math.min(1, remaining / totalMs) : 0;
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3" role="timer" aria-label={`${label} : ${seconds} secondes`}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" className="stroke-line" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          className={seconds <= 5 ? 'stroke-danger' : 'stroke-accent'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          transform="rotate(-90 32 32)"
          style={{ transition: 'stroke-dashoffset 0.2s linear' }}
        />
        <text x="32" y="38" textAnchor="middle" className="fill-fg text-lg font-semibold tabular-nums">
          {seconds}
        </text>
      </svg>
      <span className={size > 100 ? "text-2xl text-muted" : "text-sm text-muted"}>{label}</span>
    </div>
  );
}
