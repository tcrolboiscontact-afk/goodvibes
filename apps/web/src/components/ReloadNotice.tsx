/**
 * Repli d'un module chargé à la demande qui n'existe plus (site mis à jour pendant que la page
 * était ouverte) : au lieu d'un vide, on propose de recharger (boutique vide signalée par Tim, 02/12/2026).
 */
export function ReloadNotice() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line p-6 text-center lg:col-span-2">
      <p>Le site vient d’être mis à jour.</p>
      <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-fg px-5 py-2 font-medium text-bg">
        Recharger la page
      </button>
    </div>
  );
}
