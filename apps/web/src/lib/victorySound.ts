/**
 * Petite fanfare de victoire synthétisée (Web Audio, aucun fichier). Jouée uniquement sur
 * l'appareil qui diffuse la musique (le MDJ). Silencieuse si le navigateur refuse l'audio.
 */
export function playVictorySound(): void {
  try {
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.14, 0.28, 0.42, 0.7, 0.84];
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t = ctx.currentTime + (times[i] ?? 0);
      const len = i === notes.length - 1 ? 0.9 : 0.22;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + len + 0.05);
    });
    setTimeout(() => void ctx.close(), 2500);
  } catch {
    /* audio indisponible : sans effet */
  }
}
