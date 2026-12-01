import type { CatalogSong, PrivatePlayerState } from '@musicover/shared';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api.js';
import type { StoredSession } from '../lib/session.js';
import { Artwork } from './Artwork.js';
import { Card, Notice } from './ui.js';

/** Exemples de recherche proposés en mode démonstration (pas des suggestions de morceaux). */
const DEMO_EXAMPLES = ['Stromae', 'Queen', 'Daft Punk'];

interface Props {
  code: string;
  session: StoredSession;
  privateState: PrivatePlayerState;
  /** Mode Malicieux min/max : le nombre de musiques de chacun est tiré au sort. */
  randomCount?: boolean;
  onChange: (s: PrivatePlayerState) => void;
}

/** Sélection musicale privée : recherche, ajout, retrait, progression. */
export function SelectionPanel({ code, session, privateState, randomCount = false, onChange }: Props) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<CatalogSong[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [mode, setMode] = useState<'demo' | 'itunes' | 'apple-music' | null>(null);

  const { selections, requiredSongCount, maliciousBonus } = privateState;
  const chosen = new Set(selections.map((s) => s.catalogId));
  const full = selections.length >= requiredSongCount;

  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      setSearching(true);
      api
        .search(code, session, q)
        .then((r) => {
          if (cancelled) return;
          setResults(r.results);
          setMode(r.mode);
        })
        .catch((err: unknown) => !cancelled && setError(errorMessage(err)))
        .finally(() => !cancelled && setSearching(false));
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [term, code, session]);

  async function run(id: string, action: () => Promise<PrivatePlayerState>) {
    setPending(id);
    setError(null);
    try {
      onChange(await action());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {randomCount && requiredSongCount > 0 && (
        <Notice>
          Mode Malicieux : le hasard t’a attribué <strong>{requiredSongCount} musique{requiredSongCount > 1 ? 's' : ''}</strong>.
          Les autres n’ont peut-être pas le même nombre. Garde le secret !
        </Notice>
      )}
      {maliciousBonus && (
        <Notice>
          Tu as été tiré au sort : choisis <strong>une musique de plus</strong>. Garde le secret !
        </Notice>
      )}

      <Card>
        <h2 className="mb-3 flex items-baseline justify-between text-sm font-medium">
          <span>Ma sélection (secrète)</span>
          <span className={full ? 'text-success' : 'text-muted'} aria-live="polite">
            {selections.length}/{requiredSongCount}
          </span>
        </h2>
        {selections.length === 0 ? (
          <p className="text-sm text-muted">Aucun morceau pour l’instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {selections.map((s) => (
              <li key={s.id} className="flex items-center gap-3">
                <Artwork url={s.artworkUrl} seed={s.catalogId} alt={`Pochette de ${s.title}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{s.title}</span>
                  <span className="block truncate text-xs text-muted">{s.artistName}</span>
                </span>
                <button
                  type="button"
                  className="min-h-11 px-2 text-sm text-danger underline disabled:opacity-50"
                  disabled={pending !== null}
                  onClick={() => run(s.id, () => api.removeSong(code, session, s.id))}
                  aria-label={`Retirer ${s.title}`}
                >
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {mode === 'demo' && (
        <p className="rounded-lg border border-line px-3 py-2 text-xs text-muted">
          Catalogue de démonstration en attendant Apple Music (quelques centaines de titres connus).
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="search" className="text-sm font-medium">
          Rechercher un titre, un artiste ou un album
        </label>
        <input
          id="search"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="ex. Néon"
          autoComplete="off"
          className="min-h-12 rounded-xl border border-line bg-surface px-4 text-base outline-none focus:border-accent"
        />
        {full && <p className="text-xs text-muted">Sélection complète : retire un morceau pour le remplacer.</p>}
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {searching && <p className="text-sm text-muted">Recherche…</p>}
      {results && results.length === 0 && !searching && (
        <div className="flex flex-col gap-2 text-sm" role="status">
          <p>Aucun morceau trouvé pour « {term.trim()} ». Vérifie l’orthographe ou essaie le nom de l’artiste.</p>
          {mode === 'demo' && (
            <p className="text-muted">
              Exemples :{' '}
              {DEMO_EXAMPLES.map((ex, i) => (
                <span key={ex}>
                  {i > 0 && ', '}
                  <button type="button" className="underline" onClick={() => setTerm(ex)}>
                    {ex}
                  </button>
                </span>
              ))}
            </p>
          )}
        </div>
      )}
      {results && results.length > 0 && (
        <ul className="flex flex-col gap-2">
          {results.map((r) => {
            const already = chosen.has(r.catalogId);
            return (
              <li key={r.catalogId} className="flex items-center gap-3">
                <Artwork url={r.artworkUrl} seed={r.catalogId} alt={`Pochette de ${r.title}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {r.artistName} · {r.albumName}
                  </span>
                </span>
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-line px-3 text-sm disabled:opacity-50"
                  disabled={already || full || pending !== null}
                  onClick={() => run(r.catalogId, () => api.addSong(code, session, r.catalogId))}
                  aria-label={already ? `${r.title} déjà choisi` : `Ajouter ${r.title}`}
                >
                  {already ? 'Choisi ✓' : pending === r.catalogId ? '…' : 'Ajouter'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
