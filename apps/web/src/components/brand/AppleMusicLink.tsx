import { OFFICIAL_BADGE_URL, safeAppleMusicHref } from '../../lib/appleMusic.js';

interface Props {
  url: string | null | undefined;
  /** Faux : affiché sans lien (ex. sur l'appareil qui diffuse le son pendant l'écoute). */
  clickable?: boolean;
  /** discreet : téléphone pendant la partie ; main : écran principal ; inline : récapitulatif. */
  variant?: 'discreet' | 'main' | 'inline';
  className?: string;
}

/** Hauteur du badge officiel (Apple impose une taille minimale lisible : ne pas descendre en dessous). */
const BADGE_HEIGHT = { discreet: 40, main: 44, inline: 40 } as const;

const TEXT_CLASS = {
  discreet: 'text-[11px] tracking-wide text-muted opacity-70',
  main: 'text-sm tracking-wide text-muted opacity-70',
  inline: 'text-xs text-muted',
} as const;

/**
 * Mini lien vers la page du morceau sur Apple Music. Rien n'est affiché sans lien valide
 * (mode démonstration). Le titre étant déjà public pendant la manche, le lien ne révèle rien.
 */
export function AppleMusicLink({ url, clickable = true, variant = 'discreet', className = '' }: Props) {
  const href = safeAppleMusicHref(url);
  if (!href) return null;
  const content = OFFICIAL_BADGE_URL ? (
    <img src={OFFICIAL_BADGE_URL} alt="Écouter sur Apple Music" style={{ height: BADGE_HEIGHT[variant], width: 'auto' }} />
  ) : (
    <span className={TEXT_CLASS[variant]}>Écouter sur Apple Music</span>
  );
  if (!clickable) {
    return (
      <span className={`inline-flex items-center ${className}`} aria-hidden={OFFICIAL_BADGE_URL ? undefined : true}>
        {content}
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center underline-offset-2 hover:underline focus-visible:underline ${className}`}
      aria-label="Écouter ce morceau sur Apple Music (nouvel onglet)"
    >
      {content}
    </a>
  );
}
