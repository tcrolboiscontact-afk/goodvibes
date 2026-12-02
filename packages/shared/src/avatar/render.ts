import { DEFAULT_AVATAR, HAIR_COLORS, findAvatarItem, type AvatarConfig, type AvatarCosmetic } from './catalog.js';

/**
 * Dessin SVG de l'avatar (demande de Tim, 02/12/2026), généré à partir des pièces : le même code
 * sert au serveur (image /api/avatar/….svg, mise en cache longue) et à l'aperçu de l'éditeur.
 * Rien n'est animé et rien n'est téléchargé : une image de 2 à 4 Ko.
 * Toutes les entrées viennent du catalogue (couleurs vérifiées) : aucun texte libre dans le SVG.
 */

const HEX = /^#[0-9a-f]{6}$/i;
const safe = (c: string | undefined, fallback: string) => (c && HEX.test(c) ? c : fallback);

/** Éclaircit (k > 0) ou assombrit (k < 0) une couleur #rrggbb. */
export function shade(hex: string, k: number): string {
  const n = parseInt(safe(hex, '#808080').slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `#${ch.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

const col = (it: AvatarCosmetic | null, i: number, fallback: string) => safe(it?.colors?.[i], fallback);
const DARK = '#1f1410';
const MOUTH = '#7c2d12';

function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')}Z`;
}

function heartPath(cx: number, cy: number, s: number): string {
  return `M${cx} ${cy + s * 0.9} C${cx - s * 1.6} ${cy - s * 0.1} ${cx - s * 0.9} ${cy - s * 1.2} ${cx} ${cy - s * 0.45} C${cx + s * 0.9} ${cy - s * 1.2} ${cx + s * 1.6} ${cy - s * 0.1} ${cx} ${cy + s * 0.9}Z`;
}

function eyes(face: string, star: string): string {
  const open = (x: number, r = 1) =>
    `<ellipse cx="${x}" cy="94" rx="${4.6 * r}" ry="${6 * r}" fill="${DARK}"/><circle cx="${x + 1.6}" cy="${91.5}" r="${1.6 * r}" fill="#fff"/>`;
  const shut = (x: number, up = true) => `<path d="M${x - 7} 95 q7 ${up ? -6 : 6} 14 0" stroke="${DARK}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`;
  const brows = (y = 80) =>
    `<path d="M72 ${y} q8 -5 16 0 M112 ${y} q8 -5 16 0" stroke="${shade(DARK, 0.2)}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  switch (face) {
    case 'wink':
      return brows() + open(80) + shut(120);
    case 'cool':
      return (
        brows(82) +
        `<ellipse cx="80" cy="96" rx="4.6" ry="3.6" fill="${DARK}"/><ellipse cx="120" cy="96" rx="4.6" ry="3.6" fill="${DARK}"/>` +
        `<path d="M72 92 h16 M112 92 h16" stroke="${DARK}" stroke-width="3" stroke-linecap="round"/>`
      );
    case 'surprised':
      return brows(74) + open(80, 1.25) + open(120, 1.25);
    case 'sing':
      return brows(78) + shut(80, false) + shut(120, false);
    case 'star':
      return brows() + `<path d="${starPath(80, 94, 10)} ${starPath(120, 94, 10)}" fill="${star}" stroke="${shade(star, -0.3)}" stroke-width="1.2"/>`;
    default:
      return brows() + open(80) + open(120);
  }
}

function mouth(face: string): string {
  switch (face) {
    case 'grin':
    case 'star':
      return `<path d="M84 110 h32 q-2 17 -16 17 q-14 0 -16 -17z" fill="${MOUTH}"/><path d="M86 111 h28 v4.5 h-28z" fill="#fff"/>`;
    case 'cool':
      return `<path d="M91 115 q10 5 19 -3" stroke="${MOUTH}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`;
    case 'surprised':
      return `<ellipse cx="100" cy="117" rx="6" ry="8" fill="${MOUTH}"/>`;
    case 'sing':
      return (
        `<ellipse cx="100" cy="116" rx="8" ry="9" fill="${MOUTH}"/><ellipse cx="100" cy="120" rx="5" ry="3.5" fill="#f87171"/>` +
        // Une note de musique qui s'échappe.
        `<path d="M160 52 v-20 l12 -4 v20" stroke="${DARK}" stroke-width="2.6" fill="none"/><ellipse cx="157" cy="53" rx="4.5" ry="3.4" fill="${DARK}"/><ellipse cx="169" cy="49" rx="4.5" ry="3.4" fill="${DARK}"/>`
      );
    default:
      return `<path d="M88 111 q12 11 24 0" stroke="${MOUTH}" stroke-width="3.6" fill="none" stroke-linecap="round"/>`;
  }
}

function hairBack(preset: string, c: string): string {
  const d = shade(c, -0.25);
  switch (preset) {
    case 'long':
      return `<path d="M48 84 C44 28 156 28 152 84 L157 168 C140 177 122 170 113 160 L87 160 C78 170 60 177 43 168Z" fill="${d}"/>`;
    case 'curly':
      return `<circle cx="100" cy="76" r="64" fill="${d}"/>`;
    case 'bob':
      return `<path d="M46 86 C42 28 158 28 154 86 L157 132 C138 141 62 141 43 132Z" fill="${d}"/>`;
    case 'bun':
      return `<circle cx="100" cy="26" r="19" fill="${c}"/><path d="M84 30 q16 8 32 0" stroke="${d}" stroke-width="3" fill="none"/>`;
    case 'ponytail':
      return `<path d="M134 54 C180 58 176 124 160 152 C156 126 150 96 130 76Z" fill="${d}"/>`;
    default:
      return '';
  }
}

function hairFront(preset: string, c: string): string {
  switch (preset) {
    case 'long':
      return `<path d="M50 106 C42 40 76 28 100 28 C124 28 158 40 150 106 C146 80 140 62 128 56 C114 66 88 66 70 58 C60 66 54 84 50 106Z" fill="${c}"/>`;
    case 'curly':
      return [58, 72, 86, 100, 114, 128, 142]
        .map((x, i) => `<circle cx="${x}" cy="${46 + (i % 2) * 5}" r="${i === 0 || i === 6 ? 13 : 16}" fill="${c}"/>`)
        .join('');
    case 'buzz':
      return `<path d="M52 84 C50 44 76 34 100 34 C124 34 150 44 148 84 C144 64 130 52 100 50 C70 52 56 64 52 84Z" fill="${c}" opacity="0.85"/>`;
    case 'bob':
      return `<path d="M50 98 C44 36 76 26 100 26 C124 26 156 36 150 98 C148 82 146 72 142 68 L58 68 C54 72 52 82 50 98Z" fill="${c}"/>`;
    case 'ponytail':
      return `<path d="M50 88 C46 40 76 30 100 30 C130 30 156 42 150 88 C144 66 128 54 100 52 C76 52 58 64 50 88Z" fill="${c}"/>`;
    case 'spiky':
      return `<path d="M50 90 L44 52 L64 58 L60 28 L82 44 L92 14 L104 40 L120 16 L124 46 L144 30 L138 58 L158 52 L150 90 C140 68 120 60 100 60 C80 60 60 68 50 90Z" fill="${c}"/>`;
    case 'mohawk':
      return `<path d="M54 84 C52 50 76 40 100 40 C124 40 148 50 146 84 C142 66 128 58 100 56 C72 58 58 66 54 84Z" fill="${shade(c, -0.35)}" opacity="0.5"/><path d="M88 62 C84 40 90 12 100 4 C110 12 116 40 112 62Z" fill="${c}"/>`;
    default:
      // short, bun
      return `<path d="M50 90 C46 40 76 30 100 30 C126 30 156 40 150 90 C146 70 136 58 120 56 C112 64 92 66 78 60 C66 66 56 76 50 90Z" fill="${c}"/>`;
  }
}

const TORSO = 'M68 232 L62 170 Q64 150 86 145 L114 145 Q136 150 138 170 L132 232Z';

function sleeves(color: string, long: boolean): string {
  const y = long ? 210 : 186;
  const xl = long ? 56 : 58.5;
  const xr = 200 - xl;
  return `<path d="M65 158 L${xl} ${y} M135 158 L${xr} ${y}" stroke="${color}" stroke-width="19" stroke-linecap="round" fill="none"/>`;
}

function legs(pants: string, skin: string, preset: string): string {
  if (preset === 'dress') {
    return `<path d="M80 250 h16 v32 h-16z M104 250 h16 v32 h-16z" fill="${skin}"/>` + shoes('#831843');
  }
  if (preset === 'sequin') {
    return `<path d="M76 226 h22 l2 56 h-30z M102 226 h22 l6 56 h-30z" fill="${pants}"/>` + shoes('#111');
  }
  const stripe = preset === 'tracksuit' ? `<path d="M78 228 v52 M122 228 v52" stroke="#fff" stroke-width="3"/>` : '';
  return `<path d="M76 226 h22 v56 h-22z M102 226 h22 v56 h-22z" fill="${pants}"/>` + stripe + shoes('#111');
}

function shoes(c: string): string {
  return `<ellipse cx="86" cy="284" rx="15" ry="7" fill="${c}"/><ellipse cx="114" cy="284" rx="15" ry="7" fill="${c}"/>`;
}

function outfit(it: AvatarCosmetic | null, skin: string): string {
  const preset = it?.preset ?? 'tee';
  const top = col(it, 0, '#7c3aed');
  const bottom = col(it, 1, '#1e3a8a');
  const detail = col(it, 2, '#ffffff');
  const arms =
    `<path d="M64 160 L54 216 M136 160 L146 216" stroke="${skin}" stroke-width="15" stroke-linecap="round" fill="none"/>` +
    `<circle cx="54" cy="219" r="9" fill="${skin}"/><circle cx="146" cy="219" r="9" fill="${skin}"/>`;
  const neck = `<rect x="88" y="120" width="24" height="32" rx="7" fill="${shade(skin, -0.12)}"/>`;
  const base = legs(bottom, skin, preset) + arms + neck;
  const collar = `<path d="M88 146 Q100 158 112 146" stroke="${shade(top, -0.25)}" stroke-width="3" fill="none"/>`;
  switch (preset) {
    case 'hoodie':
      return (
        base +
        sleeves(top, true) +
        `<path d="${TORSO}" fill="${top}"/>` +
        `<path d="M76 150 Q100 132 124 150 Q112 162 100 162 Q88 162 76 150Z" fill="${shade(top, -0.18)}"/>` +
        `<path d="M80 204 h40 l6 24 h-52z" fill="${shade(top, -0.1)}"/>` +
        `<path d="M94 160 v20 M106 160 v20" stroke="${detail}" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'band_tee':
      return base + sleeves(top, false) + `<path d="${TORSO}" fill="${top}"/>` + collar + `<path d="M104 166 L90 194 L100 194 L94 218 L114 186 L104 186 L110 166Z" fill="${detail}"/>`;
    case 'tracksuit':
      return (
        base +
        sleeves(top, true) +
        `<path d="M65 158 L56 210 M135 158 L144 210" stroke="${detail}" stroke-width="3" fill="none"/>` +
        `<path d="${TORSO}" fill="${top}"/>` +
        `<path d="M100 147 V232" stroke="${detail}" stroke-width="2.5"/><path d="M90 146 L100 156 L110 146" stroke="${shade(top, -0.3)}" stroke-width="5" fill="none"/>`
      );
    case 'jacket':
      return (
        base +
        `<path d="${TORSO}" fill="${detail}"/>` +
        sleeves(top, true) +
        `<path d="M68 232 L62 170 Q64 150 86 145 L95 145 L93 232Z M132 232 L138 170 Q136 150 114 145 L105 145 L107 232Z" fill="${top}"/>` +
        `<path d="M86 145 L96 176 L92 150Z M114 145 L104 176 L108 150Z" fill="${shade(top, 0.25)}"/>` +
        `<circle cx="88" cy="200" r="2" fill="#a1a1aa"/><circle cx="88" cy="214" r="2" fill="#a1a1aa"/>`
      );
    case 'dress':
      return (
        base +
        `<path d="M70 200 L64 170 Q66 150 86 145 L114 145 Q134 150 136 170 L130 200Z" fill="${top}"/>` +
        `<path d="M70 198 L130 198 L152 258 Q100 270 48 258Z" fill="${top}"/>` +
        `<path d="M70 198 L130 198" stroke="${shade(top, -0.25)}" stroke-width="4"/>` +
        [
          [80, 220],
          [110, 236],
          [96, 212],
          [124, 218],
          [72, 244],
          [134, 250],
          [100, 252],
        ]
          .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="${detail}"/>`)
          .join('')
      );
    case 'suit':
      return (
        base +
        sleeves(top, true) +
        `<path d="${TORSO}" fill="${top}"/>` +
        `<path d="M88 145 L100 182 L112 145Z" fill="#fff"/>` +
        `<path d="M86 145 L99 186 L80 160Z M114 145 L101 186 L120 160Z" fill="${shade(top, 0.18)}"/>` +
        `<path d="M89 149 L100 154 L89 160Z M111 149 L100 154 L111 160Z" fill="${detail}"/><circle cx="100" cy="154" r="2.6" fill="${shade(detail, -0.2)}"/>`
      );
    case 'sequin': {
      const dots: string[] = [];
      for (let y = 160; y < 228; y += 11) for (let x = 72 + ((y / 11) % 2) * 5; x < 130; x += 10) dots.push(`<circle cx="${x}" cy="${y}" r="1.8" fill="${detail}" opacity="0.8"/>`);
      return base + sleeves(top, true) + `<path d="${TORSO}" fill="${top}"/>` + `<path d="M86 145 L100 176 L114 145Z" fill="${skin}"/>` + dots.join('');
    }
    default:
      return base + sleeves(top, false) + `<path d="${TORSO}" fill="${top}"/>` + collar;
  }
}

function jewelry(it: AvatarCosmetic | null): string {
  if (!it) return '';
  const c = col(it, 0, '#fbbf24');
  switch (it.preset) {
    case 'hoops':
      return `<circle cx="51" cy="110" r="6" stroke="${c}" stroke-width="2.6" fill="none"/><circle cx="149" cy="110" r="6" stroke="${c}" stroke-width="2.6" fill="none"/>`;
    case 'pearls': {
      const pts: string[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const x = (1 - t) ** 2 * 84 + 2 * (1 - t) * t * 100 + t * t * 116;
        const y = (1 - t) ** 2 * 147 + 2 * (1 - t) * t * 172 + t * t * 147;
        pts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${c}" stroke="#cbd5e1" stroke-width="0.6"/>`);
      }
      return pts.join('');
    }
    case 'medallion':
      return (
        `<path d="M86 147 Q100 168 114 147" stroke="${c}" stroke-width="2.5" fill="none"/>` +
        `<circle cx="100" cy="172" r="10" fill="${col(it, 1, '#111111')}" stroke="${c}" stroke-width="2.5"/><circle cx="100" cy="172" r="3" fill="${c}"/>`
      );
    default:
      return `<path d="M84 147 Q100 178 116 147" stroke="${c}" stroke-width="4.5" fill="none" stroke-dasharray="4 2.2"/>`;
  }
}

function glasses(it: AvatarCosmetic | null): string {
  if (!it) return '';
  const c = col(it, 0, '#111827');
  const temples = `<path d="M58 92 L68 92 M132 92 L142 92" stroke="${c}" stroke-width="3"/>`;
  switch (it.preset) {
    case 'shades':
      return (
        temples +
        `<rect x="66" y="85" width="28" height="18" rx="6" fill="${c}"/><rect x="106" y="85" width="28" height="18" rx="6" fill="${c}"/>` +
        `<path d="M94 91 h12" stroke="${c}" stroke-width="3"/><path d="M71 89 l7 9 M111 89 l7 9" stroke="#fff" stroke-width="2" opacity="0.35"/>`
      );
    case 'heart':
      return temples + `<path d="${heartPath(80, 94, 11)} ${heartPath(120, 94, 11)}" fill="${c}" opacity="0.92"/><path d="M91 92 h18" stroke="${c}" stroke-width="3"/>`;
    case 'visor': {
      const c2 = col(it, 1, '#a855f7');
      return (
        `<defs><linearGradient id="gv-visor" x1="0" x2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>` +
        `<rect x="58" y="84" width="84" height="20" rx="10" fill="url(#gv-visor)" opacity="0.92"/><path d="M66 90 h40" stroke="#fff" stroke-width="2.5" opacity="0.5" stroke-linecap="round"/>`
      );
    }
    default:
      return temples + `<circle cx="80" cy="94" r="11" stroke="${c}" stroke-width="3" fill="#fff" fill-opacity="0.12"/><circle cx="120" cy="94" r="11" stroke="${c}" stroke-width="3" fill="#fff" fill-opacity="0.12"/><path d="M91 94 h18" stroke="${c}" stroke-width="3"/>`;
  }
}

function headwear(it: AvatarCosmetic | null): string {
  if (!it) return '';
  const c = col(it, 0, '#111827');
  const c2 = col(it, 1, '#ef4444');
  const phones = (band: string, cup: string, accent: string) =>
    `<path d="M45 98 C38 22 162 22 155 98" stroke="${band}" stroke-width="8" fill="none" stroke-linecap="round"/>` +
    `<rect x="34" y="80" width="20" height="34" rx="9" fill="${cup}"/><rect x="146" y="80" width="20" height="34" rx="9" fill="${cup}"/>` +
    `<rect x="38" y="88" width="5" height="18" rx="2.5" fill="${accent}"/><rect x="157" y="88" width="5" height="18" rx="2.5" fill="${accent}"/>`;
  switch (it.preset) {
    case 'cat_headphones':
      return `<path d="M58 54 L54 22 L82 40Z M142 54 L146 22 L118 40Z" fill="${c}"/><path d="M61 46 L59 30 L73 39Z M139 46 L141 30 L127 39Z" fill="${c2}"/>` + phones(c, c, c2);
    case 'cap':
      return (
        `<path d="M50 76 C48 26 152 26 150 76Z" fill="${c}"/><path d="M48 74 Q100 62 166 80 Q160 90 140 86 Q100 78 50 82Z" fill="${c2}"/>` +
        `<circle cx="100" cy="32" r="4" fill="${c2}"/><path d="M100 32 V74" stroke="${shade(c, -0.2)}" stroke-width="2"/>`
      );
    case 'beanie':
      return `<path d="M50 78 C46 22 154 22 150 78Z" fill="${c}"/><rect x="46" y="64" width="108" height="18" rx="9" fill="${c2}"/><circle cx="100" cy="24" r="11" fill="${c2}"/>`;
    case 'crown':
      return (
        `<path d="M64 54 L68 20 L84 38 L100 10 L116 38 L132 20 L136 54Z" fill="${c}" stroke="${shade(c, -0.25)}" stroke-width="2"/>` +
        `<rect x="62" y="50" width="76" height="9" rx="3" fill="${shade(c, -0.15)}"/>` +
        `<circle cx="100" cy="34" r="4.5" fill="${c2}"/><circle cx="80" cy="44" r="3.2" fill="${c2}"/><circle cx="120" cy="44" r="3.2" fill="${c2}"/>`
      );
    default:
      return phones(c, c, c2);
  }
}

/** SVG complet. head : tête et épaules sur un fond doux (pastilles rondes) ; full : en pied, fond transparent. */
export function renderAvatarSvg(cfg: AvatarConfig, crop: 'head' | 'full' = 'head'): string {
  const body = findAvatarItem(cfg.body) ?? findAvatarItem(DEFAULT_AVATAR.body)!;
  const face = findAvatarItem(cfg.face) ?? findAvatarItem(DEFAULT_AVATAR.face)!;
  const hair = findAvatarItem(cfg.hair) ?? findAvatarItem(DEFAULT_AVATAR.hair)!;
  const out = findAvatarItem(cfg.outfit) ?? findAvatarItem(DEFAULT_AVATAR.outfit)!;
  const skin = col(body, 0, '#f1c27d');
  const hairColor = HAIR_COLORS[cfg.hairColor] ?? HAIR_COLORS[1];
  const top = col(out, 0, '#7c3aed');
  const parts = [
    crop === 'head'
      ? `<defs><radialGradient id="gv-bg" cx="0.5" cy="0.35" r="0.75"><stop offset="0" stop-color="${shade(top, 0.75)}"/><stop offset="1" stop-color="${shade(top, 0.35)}"/></radialGradient></defs><rect x="0" y="0" width="200" height="300" fill="url(#gv-bg)"/>`
      : '',
    hairBack(hair.preset, hairColor),
    outfit(out, skin),
    jewelry(findAvatarItem(cfg.jewelry)?.preset === 'hoops' ? null : findAvatarItem(cfg.jewelry)),
    `<circle cx="51" cy="94" r="10" fill="${skin}"/><circle cx="149" cy="94" r="10" fill="${skin}"/>`,
    `<ellipse cx="100" cy="86" rx="48" ry="50" fill="${skin}"/>`,
    `<circle cx="73" cy="108" r="7" fill="#f472b6" opacity="0.22"/><circle cx="127" cy="108" r="7" fill="#f472b6" opacity="0.22"/>`,
    eyes(face.preset, col(face, 0, '#fbbf24')),
    mouth(face.preset),
    findAvatarItem(cfg.jewelry)?.preset === 'hoops' ? jewelry(findAvatarItem(cfg.jewelry)) : '',
    hairFront(hair.preset, hairColor),
    glasses(findAvatarItem(cfg.glasses)),
    headwear(findAvatarItem(cfg.headwear)),
  ];
  const viewBox = crop === 'head' ? '28 6 144 144' : '22 0 156 296';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${parts.join('')}</svg>`;
}

/** Image en data: URI (aperçu immédiat dans l'éditeur, sans aller-retour serveur). */
export function avatarDataUri(cfg: AvatarConfig, crop: 'head' | 'full' = 'head'): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderAvatarSvg(cfg, crop))}`;
}
