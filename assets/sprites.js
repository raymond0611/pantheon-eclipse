// Thick-Outline Chibi Cel-Shaded SVG Sprite Factory (ZERO SYSTEM EMOJIS!)
// Matches our official Art Style: 3.5px #140B0C ink outlines, 2-tone cel shading, expressive eyes

const S = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${body}</svg>`;

const BASE_SHADOW = `<ellipse cx="48" cy="86" rx="24" ry="6" fill="#140B0C" fill-opacity="0.45"/>`;

export const SPRITE_SVG = {
  zeus: S(`${BASE_SHADOW}
    <path d="M22 52 Q16 74 28 80 H68 Q80 74 74 52 Z" fill="#228BE6" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <rect x="30" y="54" width="36" height="28" rx="8" fill="#F8F9FA" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M30 62 H66" stroke="#FFD43B" stroke-width="4"/>
    <circle cx="48" cy="36" r="21" fill="#FFD8B8" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M24 30 L28 14 L38 22 L48 10 L58 22 L68 14 L72 30 Q62 24 48 24 Q34 24 24 30 Z" fill="#F1F3F5" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="33,22 38,11 44,20 48,9 52,20 58,11 63,22" fill="#FFD43B" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="40" cy="36" r="3.5" fill="#140B0C"/><circle cx="56" cy="36" r="3.5" fill="#140B0C"/>
    <circle cx="41" cy="35" r="1.3" fill="#66D9E8"/><circle cx="57" cy="35" r="1.3" fill="#66D9E8"/>
    <path d="M32 45 Q48 60 64 45 Q58 55 48 56 Q38 55 32 45 Z" fill="#F1F3F5" stroke="#140B0C" stroke-width="3"/>
    <polygon points="76,18 65,42 73,42 68,62 85,36 76,36" fill="#FFD43B" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
  `),

  thor: S(`${BASE_SHADOW}
    <path d="M22 52 Q18 76 30 82 H66 Q78 76 74 52 Z" fill="#C92A2A" stroke="#140B0C" stroke-width="3.5"/>
    <rect x="29" y="54" width="38" height="28" rx="8" fill="#495057" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M28 54 Q48 63 68 54 L66 64 Q48 70 30 64 Z" fill="#E9ECEF" stroke="#140B0C" stroke-width="3"/>
    <circle cx="48" cy="36" r="20" fill="#FFD8B8" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M28 32 C28 16 68 16 68 32 Z" fill="#868E96" stroke="#140B0C" stroke-width="3.5"/>
    <polygon points="28,28 13,13 21,34" fill="#F8F9FA" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="68,28 83,13 75,34" fill="#F8F9FA" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
    <path d="M31 43 Q48 61 65 43 Q60 56 48 57 Q36 56 31 43 Z" fill="#E8590C" stroke="#140B0C" stroke-width="3"/>
    <circle cx="41" cy="36" r="3.2" fill="#140B0C"/><circle cx="55" cy="36" r="3.2" fill="#140B0C"/>
    <rect x="68" y="34" width="20" height="14" rx="3" fill="#66D9E8" stroke="#140B0C" stroke-width="3"/>
    <rect x="75" y="48" width="6" height="22" fill="#8D5B4C" stroke="#140B0C" stroke-width="2.5"/>
  `),

  ra: S(`${BASE_SHADOW}
    <path d="M12 52 L32 60 L26 74 L10 66 Z" fill="#FFD43B" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
    <path d="M84 52 L64 60 L70 74 L86 66 Z" fill="#FFD43B" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
    <rect x="30" y="54" width="36" height="28" rx="8" fill="#FFF3BF" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M30 58 Q48 68 66 58 V66 Q48 75 30 66 Z" fill="#F59F00" stroke="#140B0C" stroke-width="3"/>
    <circle cx="48" cy="14" r="10" fill="#FF922B" stroke="#140B0C" stroke-width="3"/>
    <circle cx="48" cy="38" r="19" fill="#F8F9FA" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M27 32 C27 18 69 18 69 32 L64 46 H32 Z" fill="#D9480F" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="40" r="14" fill="#F8F9FA"/>
    <polygon points="48,38 56,44 48,50 40,44" fill="#FFD43B" stroke="#140B0C" stroke-width="3"/>
    <circle cx="40" cy="36" r="3" fill="#140B0C"/><circle cx="56" cy="36" r="3" fill="#140B0C"/>
  `),

  athena: S(`${BASE_SHADOW}
    <rect x="30" y="54" width="36" height="28" rx="8" fill="#F8F9FA" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M30 60 H66" stroke="#339AF0" stroke-width="5"/>
    <circle cx="48" cy="38" r="19" fill="#FFD8B8" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M34 10 Q48 2 62 14 L58 24 H36 Z" fill="#E03131" stroke="#140B0C" stroke-width="3"/>
    <path d="M28 34 C28 16 68 16 68 34 L63 40 H33 Z" fill="#FFD43B" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="41" cy="38" r="3" fill="#140B0C"/><circle cx="55" cy="38" r="3" fill="#140B0C"/>
    <circle cx="24" cy="64" r="15" fill="#FFD43B" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="24" cy="64" r="8" fill="#FFF3BF" stroke="#140B0C" stroke-width="2"/>
  `),

  anubis: S(`${BASE_SHADOW}
    <rect x="30" y="54" width="36" height="28" rx="8" fill="#212529" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M29 54 Q48 68 67 54 L64 65 Q48 76 32 65 Z" fill="#FFD43B" stroke="#140B0C" stroke-width="3"/>
    <polygon points="34,26 30,4 43,22" fill="#212529" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="62,26 66,4 53,22" fill="#212529" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="48" cy="38" r="18" fill="#212529" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M28 36 L24 54 H34 Z M68 36 L72 54 H62 Z" fill="#339AF0" stroke="#140B0C" stroke-width="3"/>
    <polygon points="38,36 44,34 43,39" fill="#FFD43B"/><polygon points="58,36 52,34 53,39" fill="#FFD43B"/>
  `),

  achilles: S(`${BASE_SHADOW}
    <path d="M24 52 L18 80 H78 L72 52 Z" fill="#C92A2A" stroke="#140B0C" stroke-width="3.5"/>
    <rect x="31" y="54" width="34" height="28" rx="7" fill="#FAB005" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M26 14 Q48 0 70 18 L62 28 H32 Z" fill="#E03131" stroke="#140B0C" stroke-width="3.5"/>
    <rect x="29" y="22" width="38" height="32" rx="14" fill="#FFD43B" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M36 36 H60 V42 L52 46 V54 H44 V46 L36 42 Z" fill="#140B0C"/>
    <circle cx="42" cy="38" r="2.2" fill="#FFF3BF"/><circle cx="54" cy="38" r="2.2" fill="#FFF3BF"/>
  `),

  heracles: S(`${BASE_SHADOW}
    <rect x="27" y="52" width="42" height="30" rx="10" fill="#D9480F" stroke="#140B0C" stroke-width="3.5"/>
    <polygon points="48,8 58,16 70,16 68,28 74,38 64,48 48,54 32,48 22,38 28,28 26,16 38,16" fill="#F08C00" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="48" cy="38" r="15" fill="#FFD8B8" stroke="#140B0C" stroke-width="3"/>
    <circle cx="42" cy="37" r="3" fill="#140B0C"/><circle cx="54" cy="37" r="3" fill="#140B0C"/>
    <path d="M40 46 Q48 52 56 46" stroke="#5C3A21" stroke-width="3.5" stroke-linecap="round" fill="none"/>
  `),

  odin: S(`${BASE_SHADOW}
    <path d="M20 50 L16 82 H80 L76 50 Z" fill="#364FC7" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="38" r="19" fill="#FFD8B8" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M22 30 L48 8 L74 30 Z" fill="#495057" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M30 44 Q48 64 66 44 Q58 60 48 62 Q38 60 30 44 Z" fill="#E9ECEF" stroke="#140B0C" stroke-width="3"/>
    <circle cx="41" cy="37" r="4" fill="#140B0C"/><circle cx="55" cy="37" r="3.5" fill="#66D9E8" stroke="#140B0C" stroke-width="1.5"/>
    <line x1="78" y1="12" x2="78" y2="82" stroke="#FFD43B" stroke-width="4.5" stroke-linecap="round"/>
    <polygon points="78,6 71,20 85,20" fill="#66D9E8" stroke="#140B0C" stroke-width="2.5"/>
  `),

  fenrir: S(`${BASE_SHADOW}
    <rect x="26" y="54" width="44" height="28" rx="12" fill="#495057" stroke="#140B0C" stroke-width="3.5"/>
    <polygon points="30,28 24,10 42,22" fill="#343A40" stroke="#140B0C" stroke-width="3.5"/>
    <polygon points="66,28 72,10 54,22" fill="#343A40" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="38" r="20" fill="#495057" stroke="#140B0C" stroke-width="3.5"/>
    <polygon points="37,35 45,38 38,41" fill="#FA5252"/><polygon points="59,35 51,38 58,41" fill="#FA5252"/>
    <path d="M36 48 L42 44 L48 50 L54 44 L60 48" stroke="#F8F9FA" stroke-width="3" fill="none"/>
  `),

  hades: S(`${BASE_SHADOW}
    <path d="M22 50 L18 82 H78 L74 50 Z" fill="#3B2559" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="38" r="19" fill="#DEE2E6" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M28 28 L34 10 L44 22 L48 8 L52 22 L62 10 L68 28 Z" fill="#7950F2" stroke="#140B0C" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="41" cy="38" r="3.5" fill="#9775FA"/><circle cx="55" cy="38" r="3.5" fill="#9775FA"/>
  `),

  artemis: S(`${BASE_SHADOW}
    <rect x="30" y="54" width="36" height="28" rx="9" fill="#2B8A3E" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="38" r="18" fill="#FFD8B8" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M28 34 C28 16 68 16 68 34 Q54 26 48 26 Q42 26 28 34 Z" fill="#5C7CFA" stroke="#140B0C" stroke-width="3"/>
    <path d="M44 10 A10 10 0 1 0 56 22 A8 8 0 1 1 44 10 Z" fill="#FFF3BF" stroke="#140B0C" stroke-width="2.5"/>
    <circle cx="41" cy="38" r="3" fill="#140B0C"/><circle cx="55" cy="38" r="3" fill="#140B0C"/>
  `),

  hephaestus: S(`${BASE_SHADOW}
    <rect x="26" y="52" width="44" height="30" rx="8" fill="#5C3A21" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="36" r="19" fill="#F0B890" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M28 30 H68 V22 Q48 12 28 22 Z" fill="#E8590C" stroke="#140B0C" stroke-width="3"/>
    <path d="M32 44 Q48 58 64 44 Z" fill="#343A40" stroke="#140B0C" stroke-width="3"/>
    <circle cx="41" cy="36" r="3" fill="#140B0C"/><circle cx="55" cy="36" r="3" fill="#140B0C"/>
  `),

  mjolnir_altar: S(`${BASE_SHADOW}
    <circle cx="48" cy="48" r="34" fill="#2B1A1B" stroke="#FFD43B" stroke-width="3.5" stroke-dasharray="6 4"/>
    <rect x="24" y="22" width="48" height="28" rx="6" fill="#66D9E8" stroke="#140B0C" stroke-width="3.5"/>
    <rect x="43" y="50" width="10" height="28" rx="3" fill="#A66B44" stroke="#140B0C" stroke-width="3"/>
    <path d="M44 29 L52 36 L44 43 M52 29 L44 36 L52 43" stroke="#FFF3BF" stroke-width="3" fill="none"/>
  `),

  herald_vessel: S(`${BASE_SHADOW}
    <path d="M22 54 L14 66 L26 68 Z" fill="#E03131" stroke="#140B0C" stroke-width="3"/>
    <rect x="30" y="54" width="36" height="28" rx="8" fill="#0CA678" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M24 44 C24 14 72 14 72 44 Q48 58 24 44 Z" fill="#C92A2A" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="38" r="14" fill="#140B0C"/>
    <ellipse cx="42" cy="38" rx="3.5" ry="4.5" fill="#FFF3BF"/><ellipse cx="54" cy="38" rx="3.5" ry="4.5" fill="#FFF3BF"/>
  `),

  // ENEMIES & BOSSES
  deep_one: S(`${BASE_SHADOW}
    <rect x="28" y="50" width="40" height="32" rx="12" fill="#0CA678" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="36" r="20" fill="#20C997" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="38" cy="34" r="6" fill="#FFF3BF" stroke="#140B0C" stroke-width="2.5"/><circle cx="38" cy="34" r="2.5" fill="#140B0C"/>
    <circle cx="58" cy="34" r="6" fill="#FFF3BF" stroke="#140B0C" stroke-width="2.5"/><circle cx="58" cy="34" r="2.5" fill="#140B0C"/>
    <path d="M36 46 Q48 52 60 46" stroke="#140B0C" stroke-width="3" fill="none"/>
  `),

  cultist: S(`${BASE_SHADOW}
    <path d="M24 82 L32 48 H64 L72 82 Z" fill="#5F3DC4" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M26 48 L48 12 L70 48 Z" fill="#7048E8" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="48" cy="38" r="10" fill="#140B0C"/>
    <circle cx="48" cy="38" r="4" fill="#38D9A9"/>
  `),

  jotunn: S(`${BASE_SHADOW}
    <rect x="20" y="44" width="56" height="38" rx="12" fill="#339AF0" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="32" r="20" fill="#74C0FC" stroke="#140B0C" stroke-width="3.5"/>
    <polygon points="28,22 20,8 36,18" fill="#E9ECEF" stroke="#140B0C" stroke-width="3"/>
    <polygon points="68,22 76,8 60,18" fill="#E9ECEF" stroke="#140B0C" stroke-width="3"/>
    <circle cx="40" cy="32" r="3.5" fill="#FFF3BF"/><circle cx="56" cy="32" r="3.5" fill="#FFF3BF"/>
  `),

  cerberus: S(`${BASE_SHADOW}
    <rect x="24" y="54" width="48" height="28" rx="10" fill="#492338" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="28" cy="38" r="13" fill="#862E5A" stroke="#140B0C" stroke-width="3"/>
    <circle cx="68" cy="38" r="13" fill="#862E5A" stroke="#140B0C" stroke-width="3"/>
    <circle cx="48" cy="32" r="16" fill="#A61E4D" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="43" cy="30" r="2.8" fill="#FFD43B"/><circle cx="53" cy="30" r="2.8" fill="#FFD43B"/>
  `),

  hydra: S(`${BASE_SHADOW}
    <ellipse cx="48" cy="68" rx="30" ry="18" fill="#2B8A3E" stroke="#140B0C" stroke-width="3.5"/>
    <path d="M32 60 Q18 36 26 22" stroke="#2B8A3E" stroke-width="10" stroke-linecap="round"/>
    <path d="M64 60 Q78 36 70 22" stroke="#2B8A3E" stroke-width="10" stroke-linecap="round"/>
    <path d="M48 56 V24" stroke="#37B24D" stroke-width="12" stroke-linecap="round"/>
    <circle cx="26" cy="22" r="11" fill="#51CF66" stroke="#140B0C" stroke-width="3"/>
    <circle cx="70" cy="22" r="11" fill="#51CF66" stroke="#140B0C" stroke-width="3"/>
    <circle cx="48" cy="20" r="13" fill="#69DB7C" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="44" cy="18" r="2.5" fill="#FA5252"/><circle cx="52" cy="18" r="2.5" fill="#FA5252"/>
  `),

  cthulhu: S(`${BASE_SHADOW}
    <path d="M8 38 L28 52 L16 74 L6 58 Z" fill="#0B7285" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M88 38 L68 52 L80 74 L90 58 Z" fill="#0B7285" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <rect x="26" y="48" width="44" height="34" rx="14" fill="#099268" stroke="#140B0C" stroke-width="3.5"/>
    <circle cx="48" cy="34" r="22" fill="#12B886" stroke="#140B0C" stroke-width="3.5"/>
    <ellipse cx="38" cy="32" rx="6" ry="3.5" fill="#63E6BE" stroke="#140B0C" stroke-width="2"/>
    <ellipse cx="58" cy="32" rx="6" ry="3.5" fill="#63E6BE" stroke="#140B0C" stroke-width="2"/>
    <circle cx="43" cy="24" r="2.5" fill="#63E6BE"/><circle cx="53" cy="24" r="2.5" fill="#63E6BE"/>
    <path d="M36 46 Q32 62 38 72 M44 48 Q44 64 46 74 M52 48 Q52 64 50 74 M60 46 Q64 62 58 72" stroke="#140B0C" stroke-width="6" stroke-linecap="round"/>
    <path d="M36 46 Q32 62 38 72 M44 48 Q44 64 46 74 M52 48 Q52 64 50 74 M60 46 Q64 62 58 72" stroke="#20C997" stroke-width="3" stroke-linecap="round"/>
  `),

  tentacle: S(`${BASE_SHADOW}
    <path d="M48 82 Q24 62 38 38 Q50 18 62 24 Q70 28 60 38 Q48 48 58 82 Z" fill="#6741D9" stroke="#140B0C" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="42" cy="58" r="4" fill="#38D9A9" stroke="#140B0C" stroke-width="2"/>
    <circle cx="46" cy="42" r="3.5" fill="#38D9A9" stroke="#140B0C" stroke-width="2"/>
    <circle cx="54" cy="28" r="3" fill="#38D9A9" stroke="#140B0C" stroke-width="2"/>
  `),
};

const imageCache = new Map();

export function getSpriteSvg(key) {
  return SPRITE_SVG[key] || SPRITE_SVG.herald_vessel;
}

export function getSpriteDataUri(key) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(getSpriteSvg(key));
}

export function getSpriteImage(key) {
  const k = SPRITE_SVG[key] ? key : 'herald_vessel';
  if (imageCache.has(k)) return imageCache.get(k);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(SPRITE_SVG[k]);
  imageCache.set(k, img);
  return img;
}
