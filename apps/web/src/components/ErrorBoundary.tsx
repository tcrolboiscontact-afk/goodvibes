import { Component, type ReactNode } from 'react';

interface State {
  failed: boolean;
}

/**
 * Filet de sécurité de toute l'appli (02/12/2026) : une erreur d'affichage ne laisse plus un écran
 * noir ; on propose de recharger (la partie entre amis reprend grâce à la reconnexion).
 */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error('Erreur d’affichage', error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-xl font-bold">Oups, l’écran n’a pas pu s’afficher.</p>
        <p className="max-w-sm text-muted">Le site vient peut-être d’être mis à jour. Recharge la page : ta partie reprend où elle en était.</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-fg px-6 py-3 font-semibold text-bg">
          Recharger
        </button>
      </div>
    );
  }
}
