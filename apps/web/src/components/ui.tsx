import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

const SCREEN_WIDTH = {
  /** Formulaires courts : colonne étroite, même sur ordinateur. */
  narrow: 'max-w-md',
  /** Pages de lecture (CGU…) : colonne confortable à lire sur ordinateur. */
  prose: 'max-w-md md:max-w-3xl',
  /** Pages riches (accueil, compte, ROOM) : plusieurs colonnes sur ordinateur. */
  wide: 'max-w-md md:max-w-3xl lg:max-w-6xl',
} as const;

export function Screen({ children, width = 'narrow' }: { children: ReactNode; width?: keyof typeof SCREEN_WIDTH }) {
  return (
    <main
      className={`mx-auto flex min-h-dvh w-full ${SCREEN_WIDTH[width]} flex-col gap-6 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-8`}
    >
      {children}
    </main>
  );
}

export function Title({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
      {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
    </header>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary';
  busy?: boolean;
};

export function Button({ variant = 'primary', busy, disabled, className = '', children, ...rest }: ButtonProps) {
  const base =
    'min-h-12 w-full rounded-xl px-4 text-base font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50';
  const styles =
    variant === 'primary'
      ? 'bg-fg text-bg hover:opacity-90'
      : 'border border-line bg-transparent text-fg hover:bg-surface';
  return (
    <button className={`${base} ${styles} ${className}`} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy ? 'Un instant…' : children}
    </button>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | null;
};

export function TextField({ label, error, id, ...rest }: InputProps) {
  const inputId = id ?? `f-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <label htmlFor={inputId} className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <input
        id={inputId}
        className="min-h-12 rounded-xl border border-line bg-surface px-4 text-base outline-none focus:border-accent"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-err` : undefined}
        {...rest}
      />
      {error && (
        <span id={`${inputId}-err`} role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </label>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</section>;
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl px-4 py-3 text-sm ${tone === 'error' ? 'bg-danger/15 text-danger' : 'bg-surface text-muted'}`}
    >
      {children}
    </p>
  );
}

/**
 * Onglets accessibles (rôle tablist). Téléphone : barre défilante ; ordinateur : onglets soulignés.
 * Le contenu de l'onglet actif est rendu par le parent.
 */
export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: readonly { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid border-b border-line md:flex md:gap-1"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`panel-${t.id}`}
          onClick={() => onChange(t.id)}
          className={`-mb-px min-h-11 truncate border-b-2 px-0 text-[13px] font-medium transition sm:text-sm md:px-4 ${
            active === t.id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
