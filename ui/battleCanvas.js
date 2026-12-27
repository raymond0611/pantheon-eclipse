// 60fps Canvas2D Real-Time Battle Renderer v0.7.0
// Commercial-Grade Mythic Combat Presentation:
// - 4 Illustrated Biome Arena Backdrops (Olympus / Asgard Bifrost / Duat Temple / Sunken R'lyeh)
// - True Melee vs. Ranged Combat Acting (4-phase Dash-Lunge-Slash + Afterimages + Knockback Recoil)
// - Hades-Style 3-Layer Thick-Ink Slash Arcs + Curated Kenney CC0 High-Res VFX Textures
// - pixelfx-Inspired Hitstop Director + Directional Damped-Spring Screen Shake
// - 4-Layer Spell Cadence for [SPACE] Herald Snap & Boss Casts (Zero Screen-Blocking Clutter!)
// - Staggered Floating Combat Text, Heal/Shield/Shatter VFX, Synchronized Organic Audio, A+B Typography

import { getPortraitImage } from '../assets/portraits.js';
import { pick, locUnitName } from '../engine/i18n.js';
import {
  VfxEngine,
  preloadVfxTextures,
  resolvePalette,
  getTintedTexture,
} from './vfxEngine.js';

const FONT_UI = '"Fredoka", "Chocolate Classical Sans", "Noto Sans TC", sans-serif';
const FONT_DISPLAY = '"Cinzel", "Noto Serif TC", Georgia, serif';
const POPUP_OFFSETS = [
  [0, -8],
  [-24, -22],
  [24, -20],
  [-18, -36],
  [20, -34],
  [0, -46],
];

// Build a crisp 7-segment jagged main trunk + 2 secondary forks for 20Hz stepped mythic thunder
function buildBoltPoints(x1, y1, x2, y2) {
  const segs = 7;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.min(26, Math.max(11, len * 0.085));
  const pts = [{ x: x1, y: y1 }];
  for (let s = 1; s < segs; s++) {
    const t = s / segs;
    const envelope = Math.sin(t * Math.PI);
    const jitter = (Math.random() - 0.5) * 2 * amp * (0.45 + 0.55 * envelope);
    pts.push({
      x: x1 + dx * t + nx * jitter,
      y: y1 + dy * t + ny * jitter,
    });
  }
  pts.push({ x: x2, y: y2 });

  const forks = [];
  const branchIndices = [2, 4];
  for (let f = 0; f < branchIndices.length; f++) {
    const bi = branchIndices[f];
    const origin = pts[bi];
    const side = f === 0 ? 1 : -1;
    const forkLen = Math.min(48, Math.max(20, len * 0.22));
    const tx = dx / len;
    const ty = dy / len;
    const midX = origin.x + (tx * 0.55 + nx * side * 0.72) * forkLen * 0.55 + (Math.random() - 0.5) * 10;
    const midY = origin.y + (ty * 0.55 + ny * side * 0.72) * forkLen * 0.55 + (Math.random() - 0.5) * 10;
    const endX = origin.x + (tx * 0.45 + nx * side * 0.85) * forkLen + (Math.random() - 0.5) * 14;
    const endY = origin.y + (ty * 0.45 + ny * side * 0.85) * forkLen + (Math.random() - 0.5) * 14;
    forks.push([origin, { x: midX, y: midY }, { x: endX, y: endY }]);
  }
  return { pts, forks };
}

function truncateLabel(ctx, text, maxWidth) {
  if (!text || ctx.measureText(text).width <= maxWidth) return text;
  const ell = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + ell).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, Math.max(1, lo)) + ell;
}

const ARENA_BG_PATHS = {
  greek: './assets/bg/arena_greek.jpg',
  norse: './assets/bg/arena_norse.jpg',
  egypt: './assets/bg/arena_egypt.jpg',
  cthulhu: './assets/bg/arena_rlyeh.jpg',
};

// All 12 Authentic Astronomical Zodiac Constellation Star Maps (normalized [-1..1] coords + edges)
const ZODIAC_CONSTELLATIONS = {
  aries: {
    stars: [[-0.72, -0.35], [-0.15, -0.18], [0.42, 0.08], [0.76, 0.42]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
  taurus: {
    stars: [[-0.85, -0.58], [-0.28, -0.12], [-0.02, 0.14], [0.24, -0.08], [0.82, -0.46], [0.10, 0.58], [-0.36, 0.48]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [1, 6]],
  },
  gemini: {
    stars: [[-0.45, -0.78], [0.35, -0.72], [-0.55, -0.22], [-0.22, -0.15], [0.22, -0.12], [0.58, -0.18], [-0.52, 0.65], [-0.12, 0.68], [0.24, 0.66], [0.60, 0.62]],
    edges: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [3, 4], [2, 6], [3, 7], [4, 8], [5, 9]],
  },
  cancer: {
    stars: [[-0.08, -0.76], [0.00, -0.10], [-0.58, 0.62], [0.56, 0.56], [-0.45, -0.45]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4]],
  },
  leo: {
    stars: [[-0.52, -0.68], [-0.26, -0.76], [-0.16, -0.48], [-0.34, -0.24], [-0.18, 0.05], [-0.38, 0.36], [0.32, -0.06], [0.82, 0.14], [0.36, 0.42]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [6, 7], [7, 8], [8, 5], [6, 8]],
  },
  virgo: {
    stars: [[-0.74, -0.35], [-0.32, -0.28], [0.08, -0.48], [0.45, -0.12], [0.06, 0.16], [-0.38, 0.12], [0.68, 0.46], [-0.62, 0.56]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 1], [3, 6], [5, 7]],
  },
  libra: {
    stars: [[0.00, -0.72], [-0.66, -0.05], [0.66, -0.08], [-0.38, 0.64], [0.42, 0.62]],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4]],
  },
  scorpio: {
    stars: [[-0.78, -0.58], [-0.64, -0.25], [-0.74, 0.08], [-0.36, -0.22], [-0.04, -0.12], [0.22, 0.14], [0.34, 0.52], [0.62, 0.72], [0.84, 0.50], [0.76, 0.24]],
    edges: [[0, 3], [1, 3], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]],
  },
  sagittarius: {
    stars: [[-0.58, -0.10], [-0.15, -0.68], [0.26, -0.16], [0.68, -0.42], [0.58, 0.28], [0.16, 0.46], [-0.34, 0.42]],
    edges: [[0, 1], [1, 2], [2, 5], [5, 6], [6, 0], [2, 3], [3, 4], [4, 5]],
  },
  capricorn: {
    stars: [[-0.78, -0.42], [-0.20, -0.22], [0.76, -0.48], [0.46, 0.24], [-0.06, 0.58], [-0.52, 0.22]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]],
  },
  aquarius: {
    stars: [[-0.58, -0.55], [-0.12, -0.42], [0.18, -0.64], [0.34, -0.26], [0.02, 0.08], [-0.42, 0.36], [0.38, 0.32], [0.68, 0.66], [-0.18, 0.70]],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [4, 5], [4, 6], [6, 7], [5, 8]],
  },
  pisces: {
    stars: [[-0.76, -0.48], [-0.52, -0.62], [-0.42, -0.34], [-0.66, -0.22], [-0.28, 0.08], [0.02, 0.58], [0.44, 0.16], [0.76, -0.36]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [4, 5], [5, 6], [6, 7]],
  },
};

// ==================== TRUE MELEE VS. RANGED CLASSIFICATION ====================
// Maps every player hero (data/units.json) and enemy archetype (data/waves.json)
// to accurate combat style, Hades slash variant, and mythic palette.

const HERO_COMBAT_PROFILES = {
  // Greek Melee
  achilles: { style: 'melee', slash: 'spear', palette: 'greek' },
  heracles: { style: 'melee', slash: 'heavy', palette: 'greek', heavy: true },
  athena: { style: 'melee', slash: 'spear', palette: 'greek' },
  hephaestus: { style: 'melee', slash: 'heavy', palette: 'egypt', heavy: true },
  poseidon: { style: 'melee', slash: 'spear', palette: 'tempest' },
  hades: { style: 'melee', slash: 'sword', palette: 'underworld' },
  ares: { style: 'melee', slash: 'spear', palette: 'war' },
  cerberus: { style: 'melee', slash: 'claw', palette: 'underworld' },
  minotaur: { style: 'melee', slash: 'heavy', palette: 'greek', heavy: true },

  // Norse Melee
  einherjar: { style: 'melee', slash: 'sword', palette: 'norse' },
  loki: { style: 'melee', slash: 'sword', palette: 'trickster' },
  thor: { style: 'melee', slash: 'heavy', palette: 'norse', heavy: true },
  fenrir: { style: 'melee', slash: 'claw', palette: 'norse' },
  tyr: { style: 'melee', slash: 'heavy', palette: 'norse', heavy: true },
  valkyrie: { style: 'melee', slash: 'spear', palette: 'norse' },

  // Egypt Melee
  mummy_guard: { style: 'melee', slash: 'sword', palette: 'egypt' },
  bastet: { style: 'melee', slash: 'claw', palette: 'egypt' },
  anubis: { style: 'melee', slash: 'sword', palette: 'underworld' },
  sekhmet: { style: 'melee', slash: 'claw', palette: 'egypt', heavy: true },
  sobek: { style: 'melee', slash: 'heavy', palette: 'egypt', heavy: true },
  osiris: { style: 'melee', slash: 'sword', palette: 'egypt' },

  // Ranged / Casters
  herald_vessel: { style: 'ranged', bolt: 'eldritch', rune: 'magic_02', palette: 'vessel' },
  severed_herald: { style: 'ranged', bolt: 'eldritch', rune: 'magic_02', palette: 'vessel' },
  artemis: { style: 'ranged', bolt: 'lance', rune: 'magic_05', palette: 'lunar' },
  aphrodite: { style: 'ranged', bolt: 'orb', rune: 'magic_02', palette: 'charm' },
  medusa: { style: 'ranged', bolt: 'orb', rune: 'magic_02', palette: 'plague' },
  apollo: { style: 'ranged', bolt: 'lance', rune: 'magic_04', palette: 'egypt' },
  zeus: { style: 'ranged', bolt: 'lightning', rune: 'magic_05', palette: 'greek' },
  hela: { style: 'ranged', bolt: 'orb', rune: 'magic_05', palette: 'norse' },
  odin: { style: 'ranged', bolt: 'lance', rune: 'magic_05', palette: 'norse' },
  thoth: { style: 'ranged', bolt: 'orb', rune: 'magic_04', palette: 'egypt' },
  isis: { style: 'ranged', bolt: 'orb', rune: 'magic_04', palette: 'egypt' },
  ra: { style: 'ranged', bolt: 'solar', rune: 'magic_04', palette: 'egypt' },
};

const ENEMY_COMBAT_PROFILES = {
  deep_one: { style: 'melee', slash: 'spear', palette: 'cthulhu' },
  jotunn: { style: 'melee', slash: 'heavy', palette: 'norse', heavy: true },
  ammit: { style: 'melee', slash: 'claw', palette: 'egypt', heavy: true },
  tentacle: { style: 'melee', slash: 'heavy', palette: 'cthulhu', heavy: true },
  berserker: { style: 'melee', slash: 'heavy', palette: 'cthulhu', heavy: true },
  guardian: { style: 'melee', slash: 'sword', palette: 'cthulhu' },
  cultist: { style: 'ranged', bolt: 'eldritch', rune: 'magic_02', palette: 'cthulhu' },
  cthulhu: { style: 'ranged', bolt: 'eldritch', rune: 'magic_02', palette: 'cthulhu', heavy: true },
};

export function classifyUnitCombat(unit) {
  if (!unit) return { style: 'ranged', bolt: 'orb', rune: 'magic_02', palette: 'greek' };
  if (unit.side === 'player') {
    const id = unit.def?.id || '';
    if (HERO_COMBAT_PROFILES[id]) return HERO_COMBAT_PROFILES[id];
    const domains = unit.def?.domains || [];
    const pantheon = unit.def?.pantheon || 'greek';
    if (domains.includes('war') || domains.includes('behemoth') || domains.includes('bastion') || domains.includes('forge')) {
      return { style: 'melee', slash: domains.includes('behemoth') ? 'heavy' : 'sword', palette: pantheon };
    }
    return { style: 'ranged', bolt: 'orb', rune: 'magic_04', palette: pantheon };
  }
  const sprite = (unit.sprite || '').toLowerCase();
  if (ENEMY_COMBAT_PROFILES[sprite]) return ENEMY_COMBAT_PROFILES[sprite];
  if (sprite.includes('cult') || sprite.includes('priest') || sprite.includes('mage') || sprite.includes('cthulhu')) {
    return { style: 'ranged', bolt: 'eldritch', rune: 'magic_02', palette: 'cthulhu' };
  }
  return { style: 'melee', slash: 'sword', palette: 'cthulhu' };
}

const arenaBgCache = new Map();
function getArenaBg(realm) {
  if (typeof Image === 'undefined') return null;
  const key = ARENA_BG_PATHS[realm] ? realm : 'greek';
  if (!arenaBgCache.has(key)) {
    const img = new Image();
    img.src = ARENA_BG_PATHS[key];
    if (img.decode) img.decode().catch(() => {});
    arenaBgCache.set(key, img);
  }
  return arenaBgCache.get(key);
}

// Eagerly preload all 4 biome arena backdrops + all 16 Kenney VFX textures so Frame 1 renders with ZERO delay!
export function preloadArenaBackdrops() {
  for (const key of Object.keys(ARENA_BG_PATHS)) getArenaBg(key);
  preloadVfxTextures();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function pushCapped(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

function easeOutCubic(t) {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

function easeOutBack(t) {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

// 4-phase melee lunge timings (seconds): Wind-up -> Dash-Lunge -> Apex Contact Hold -> Spring Return
const WINDUP_DUR = 0.065;
const DASH_DUR = 0.11;
const APEX_HOLD_DUR = 0.045;
const RETURN_DUR = 0.14;
const TOTAL_LUNGE_DUR = WINDUP_DUR + DASH_DUR + APEX_HOLD_DUR + RETURN_DUR;

export class BattleCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.vfx = new VfxEngine();
    preloadArenaBackdrops();
    this.reset();
  }

  reset() {
    this.vfx.reset();
    this.bolts = [];
    this.projectiles = [];
    this.popups = [];
    this.afterimages = [];
    this.sfxQueue = []; // dt-stepped audio queue (synced with hitstop / pause / 2x speed!)
    this.popupSlots = new Map(); // Per-targetUid ring counter for clean staggered floating text!
    this.unitAnim = new Map(); // Per-unit 4-phase melee lunge, cast pose, recoil spring, hit-flash!
    this.hpTrails = new Map(); // Task 005: Delayed white hit-trail per unit uid!
    this.zodiacBanner = null; // Sleek top-center non-blocking Zodiac activation banner!
    this.zodiacStarMap = null; // Ethereal background constellation star-chart in center sky!
    this.screenFlash = 0;
    this.screenFlashColor = '#FFD43B';
    this._sfx = null;
    this.camZoom = 1.0;
    this.targetZoom = 1.0;
    this.camX = this.canvas.width * 0.5;
    this.camY = this.canvas.height * 0.5;
    this.targetCamX = this.canvas.width * 0.5;
    this.targetCamY = this.canvas.height * 0.5;
    this.camHoldTimer = 0;
    this.slowMoTimer = 0;
    this.unitCoords = new Map();
    this.unitBaseCoords = new Map();
  }

  _queueSfx(delay, fn) {
    if (typeof fn !== 'function') return;
    if (!delay || delay <= 0) {
      fn();
      return;
    }
    pushCapped(this.sfxQueue, { delay, fn }, 48);
  }

  _pushPopup(targetUid, popup) {
    // Anti-spaghetti: cap concurrent non-crit popups per target at 3
    if (targetUid && !popup.isCrit) {
      let count = 0;
      let oldestIdx = -1;
      for (let i = 0; i < this.popups.length; i++) {
        const p = this.popups[i];
        if (p.targetUid === targetUid && !p.isCrit) {
          if (oldestIdx === -1) oldestIdx = i;
          count++;
        }
      }
      if (count >= 3 && oldestIdx !== -1) {
        this.popups.splice(oldestIdx, 1);
      }
    }
    pushCapped(this.popups, { ...popup, targetUid: targetUid || null }, 30);
  }

  _nextPopupOffset(uid) {
    const key = uid || '__global__';
    const idx = this.popupSlots.get(key) || 0;
    this.popupSlots.set(key, (idx + 1) % POPUP_OFFSETS.length);
    return POPUP_OFFSETS[idx];
  }

  _getAnim(uid) {
    if (!this.unitAnim.has(uid)) {
      this.unitAnim.set(uid, {
        // 4-phase melee lunge state
        lunge: null,
        // Ranged cast animation timer
        castTimer: 0,
        castDirX: 1,
        castDirY: 0,
        // Target knockback recoil damped spring
        recoilX: 0,
        recoilY: 0,
        recoilVx: 0,
        recoilVy: 0,
        squashTimer: 0,
        flashTimer: 0,
        shieldFlashTimer: 0,
      });
    }
    return this.unitAnim.get(uid);
  }

  _triggerRecoil(uid, dirX, dirY, power = 14) {
    const anim = this._getAnim(uid);
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    anim.recoilVx += nx * power * 18;
    anim.recoilVy += ny * power * 18;
    anim.squashTimer = 0.16;
    anim.flashTimer = 0.15;
  }

  triggerCameraFocus(x, y, zoom = 1.08, hold = 0.35, slowMo = 0.20) {
    this.targetCamX = Math.max(this.canvas.width * 0.36, Math.min(this.canvas.width * 0.64, x));
    this.targetCamY = Math.max(this.canvas.height * 0.36, Math.min(this.canvas.height * 0.64, y));
    this.targetZoom = zoom;
    this.camHoldTimer = Math.max(this.camHoldTimer, hold);
    this.slowMoTimer = Math.max(this.slowMoTimer, slowMo);
  }

  getTimeScale() {
    return this.slowMoTimer > 0 ? 0.42 : 1.0;
  }

  primeCoords(engine) {
    this.unitCoords.clear();
    this.unitBaseCoords.clear();
    for (const u of [...engine.allies, ...engine.enemies]) {
      const pos = this.getPos(u);
      this.unitCoords.set(u.uid, pos);
      this.unitBaseCoords.set(u.uid, pos);
    }
  }

  getPos(u) {
    const w = this.canvas.width;
    if (u.side === 'player') {
      const x = 96 + u.c * 102 + (u.r - 2) * 5;
      const y = 54 + u.r * 108;
      return { x, y };
    }
    const x = w - 268 + (u.c - 0.5) * 164 - (u.r - 1) * 8;
    const y = 130 + u.r * 148;
    return { x, y };
  }

  _findUnit(engine, uid) {
    if (!engine || !uid) return null;
    for (const u of engine.allies) if (u.uid === uid) return u;
    for (const u of engine.enemies) if (u.uid === uid) return u;
    return null;
  }

  _fireMeleeApex(lunge) {
    if (!lunge || lunge.impactFired) return;
    lunge.impactFired = true;

    // Synchronized organic melee slash audio right at exact blade impact frame!
    this._sfx?.playSlash?.(lunge.slashStyle || lunge.slashVariant || 'sword', lunge.isCrit);

    const pal = resolvePalette(lunge.paletteKey);
    const dx = lunge.targetX - lunge.startX;
    const dy = lunge.targetY - lunge.startY;
    const angle = Math.atan2(dy, dx);

    // 1. Hades 3-Layer Thick-Ink Slash Arc centered cleanly through target
    this.vfx.spawnInkSlash({
      x: lunge.targetX,
      y: lunge.targetY,
      angle,
      variant: lunge.slashVariant,
      palette: pal,
      scale: lunge.isBoss ? 1.32 : 1.0,
      flip: lunge.flip,
      isCrit: lunge.isCrit,
    });

    // 2. Kenney Radial Impact Burst + Sparks
    this.vfx.spawnImpactBurst({
      x: lunge.targetX,
      y: lunge.targetY,
      palette: pal,
      isCrit: lunge.isCrit,
      heavy: lunge.heavy,
      dirX: dx,
      dirY: dy,
    });

    if (lunge.isCrit) {
      this.vfx.spawnFloorDecal({
        x: lunge.targetX,
        y: lunge.targetY + 26,
        radius: lunge.isBoss ? 68 : 44,
        kind: 'crit',
        color: pal.primary,
        life: 2.6,
      });
    }

    // 3. Target White Hit-Flash + Directional Knockback Recoil Spring & Squash
    this._triggerRecoil(lunge.targetUid, dx, dy, lunge.isCrit ? 19 : lunge.heavy ? 16 : 12);

    // 4. Directional Screen Shake + Brief Hitstop on Crits / Heavy Strikes
    this.vfx.addShake(lunge.isCrit ? 6.5 : lunge.heavy ? 4.4 : 2.6, dx, dy);
    if (lunge.isCrit || lunge.heavy) {
      this.vfx.triggerHitstop(lunge.isCrit ? 40 : 34);
    }
  }

  spawnLocalImpact(p, element, isCrit) {
    const pal = resolvePalette(element, 'greek');
    this.vfx.spawnImpactBurst({
      x: p.x,
      y: p.y,
      palette: pal,
      isCrit: !!isCrit,
      heavy: element === 'solar' || element === 'underworld',
      dirX: 1,
      dirY: 0,
    });
  }

  ingestFx(fxList, engine, sfx) {
    if (sfx) this._sfx = sfx;

    // Pre-scan batch so melee attackArc knows if its matching hit was a crit / execute,
    // and damageText knows to align its popup timing with the melee blade impact!
    const critByTarget = new Map();
    const meleeDelayByTarget = new Map();
    const projDelayByTarget = new Map();

    for (const fx of fxList) {
      if (fx.type === 'damageText' && !fx.isDot && (fx.isCrit || fx.isExecute)) {
        critByTarget.set(`${fx.attackerUid ?? ''}|${fx.targetUid}`, true);
      }
    }

    for (const fx of fxList) {
      if (fx.type === 'screenShake') {
        this.vfx.addShake(Math.min(11, fx.power || 5), 0, -1);
      } else if (fx.type === 'bossWarn') {
        if (sfx) sfx.playBossWarn();
        const bp = this.unitBaseCoords.get(fx.from) || this.unitCoords.get(fx.from);
        if (bp) {
          this.triggerCameraFocus(bp.x - 90, bp.y, 1.07, 0.45, 0.0);
          this.vfx.spawnTextureEffect({
            texture: 'magic_02',
            x: bp.x,
            y: bp.y,
            color: '#FA5252',
            sizeStart: 130,
            sizeEnd: 235,
            rotation: 0,
            rotSpeed: 1.4,
            alpha: 0.78,
            life: 0.85,
            blend: 'lighter',
            layer: 'bg',
          });
        }
        this.vfx.addShake(5.5, -1, 0);
        this.screenFlash = 0.22;
        this.screenFlashColor = '#FA5252';
      } else if (fx.type === 'bossWave') {
        if (typeof sfx?.duckBgm === 'function') sfx.duckBgm(0.4, 0.45);
        const a = this.unitBaseCoords.get(fx.from) || this.unitCoords.get(fx.from) || { x: this.canvas.width * 0.78, y: this.canvas.height * 0.5 };
        this.triggerCameraFocus(this.canvas.width * 0.50, this.canvas.height * 0.5, 1.07, 0.38, 0.20);
        this.vfx.spawnFloorDecal({
          x: a.x,
          y: a.y + 48,
          radius: 135,
          kind: 'crack',
          color: '#FA5252',
          life: 4.0,
        });
        this.vfx.spawnSpellBurst({
          x: a.x,
          y: a.y,
          palette: 'cthulhu',
          radius: 210,
          runeTexture: 'magic_02',
          withEmbers: true,
          withSmoke: true,
          emberCount: 14,
          hitstopMs: 52,
          shake: 11,
        });
        for (const ally of engine.allies.filter(u => u.alive && !u.def?.isRelicTile)) {
          this._triggerRecoil(ally.uid, -1, 0, 15);
        }
        this.screenFlash = 0.28;
        this.screenFlashColor = '#20C997';
      } else if (fx.type === 'reinforce') {
        this.primeCoords(engine);
        if (sfx) sfx.playBossWarn();
        this.screenFlash = 0.20;
        this.screenFlashColor = '#FF6B6B';
        this.vfx.addShake(5.0, -1, 0);
        this.zodiacBanner = {
          kind: 'reinforce',
          name: pick('增援來襲', 'REINFORCEMENTS'),
          effect: fx.banner || pick('敵方增援登陸戰場！', 'Enemy reinforcements have arrived!'),
          color: '#FF6B6B',
          life: 1.6,
          maxLife: 1.6,
        };
        for (const uid of (fx.uids || [])) {
          const ep = this.unitBaseCoords.get(uid) || this.unitCoords.get(uid);
          if (ep) {
            this.vfx.spawnCastRune({
              x: ep.x,
              y: ep.y,
              palette: 'cthulhu',
              size: 105,
              texture: 'magic_05',
              life: 0.52,
            });
            this.vfx.spawnTextureEffect({
              texture: 'circle_02',
              x: ep.x,
              y: ep.y,
              color: '#38D9A9',
              sizeStart: 30,
              sizeEnd: 120,
              alpha: 0.72,
              life: 0.40,
              blend: 'lighter',
              layer: 'bg',
            });
          }
        }
      } else if (fx.type === 'zodiacShift') {
        if (sfx) sfx.playZodiac();
        const col = fx.zodiac?.color || '#FFD43B';
        this.screenFlash = 0.16;
        this.screenFlashColor = col;
        this.zodiacBanner = {
          kind: 'zodiac',
          name: fx.zodiac?.name || pick('星象輪轉', 'Zodiac Shift'),
          effect: fx.zodiac?.effect || '',
          color: col,
          life: 1.15,
          maxLife: 1.15,
        };
        this.zodiacStarMap = {
          id: fx.zodiac?.id || 'leo',
          color: col,
          life: 2.5,
          maxLife: 2.5,
        };
        const targets = engine.allies.filter(a => a.alive && !a.def?.isRelicTile);
        for (const u of targets) {
          const up = this.unitBaseCoords.get(u.uid) || this.unitCoords.get(u.uid);
          if (!up) continue;
          this.vfx.spawnTextureEffect({
            texture: 'star_07',
            x: up.x,
            y: up.y - 12,
            color: col,
            sizeStart: 20,
            sizeEnd: 54,
            rotation: Math.random() * Math.PI,
            rotSpeed: 1.8,
            alpha: 0.72,
            life: 0.36,
            blend: 'lighter',
            layer: 'fg',
          });
        }
      } else if (fx.type === 'solarDetonate') {
        const p = this.unitBaseCoords.get(fx.targetUid) || this.unitCoords.get(fx.targetUid);
        if (p) {
          this.triggerCameraFocus(p.x, p.y, 1.07, 0.30, 0.14);
          this.vfx.spawnFloorDecal({
            x: p.x,
            y: p.y + 28,
            radius: 78,
            kind: 'scorch',
            color: '#FF922B',
            life: 3.8,
          });
          this.vfx.spawnSpellBurst({
            x: p.x,
            y: p.y,
            palette: 'egypt',
            radius: 138,
            runeTexture: 'magic_04',
            withEmbers: true,
            withSmoke: false,
            emberCount: 14,
            hitstopMs: 42,
            shake: 7.5,
          });
        }
      } else if (fx.type === 'unitDeath') {
        const deadUnit = this._findUnit(engine, fx.uid);
        const isBoss = !!deadUnit?.isBossUnit;
        sfx?.playDeath?.(isBoss);
        const p = this.unitBaseCoords.get(fx.uid) || this.unitCoords.get(fx.uid);
        if (p) {
          const pal = fx.side === 'player' ? resolvePalette('war') : resolvePalette('cthulhu');
          const spriteKey = (deadUnit?.sprite || '').toLowerCase();
          const isEldritchDeath = fx.side === 'enemy' && (
            spriteKey.includes('deep_one') ||
            spriteKey.includes('cthulhu') ||
            spriteKey.includes('cultist') ||
            spriteKey.includes('tentacle')
          );
          this.vfx.spawnFloorDecal({
            x: p.x,
            y: p.y + (isBoss ? 52 : 28),
            radius: isBoss ? 112 : 48,
            kind: isBoss ? 'crack' : (isEldritchDeath ? 'poison' : 'scorch'),
            color: isBoss ? '#38D9A9' : (isEldritchDeath ? '#20C997' : pal.secondary),
            life: isBoss ? 5.0 : 3.2,
          });
          this.vfx.spawnSpellBurst({
            x: p.x,
            y: p.y,
            palette: pal,
            radius: isBoss ? 185 : 86,
            runeTexture: 'magic_05',
            withEmbers: true,
            withSmoke: true,
            emberCount: isBoss ? 16 : 9,
            hitstopMs: isBoss ? 55 : (fx.side === 'enemy' ? 35 : 0),
            shake: isBoss ? 11 : 4.5,
          });
        }
      } else if (fx.type === 'healText') {
        sfx?.playHeal?.();
        const p = this.unitBaseCoords.get(fx.targetUid) || this.unitCoords.get(fx.targetUid);
        const amt = Math.round(fx.amount || 0);
        if (p && amt > 0) {
          const [ox, oy] = this._nextPopupOffset(fx.targetUid);
          this.vfx.spawnHealSparkles(p.x, p.y, 3);
          this._pushPopup(fx.targetUid, {
            x: p.x + ox,
            y: Math.max(26, p.y - 46 + oy),
            vy: -38,
            text: `+${amt}`,
            fontSize: amt >= 180 ? 18 : 15,
            isCrit: false,
            isDot: false,
            color: '#51CF66',
            delay: 0,
            life: 0.78,
            maxLife: 0.78,
          });
        }
      } else if (fx.type === 'shieldGain') {
        if (typeof sfx?.playShieldGain === 'function') sfx.playShieldGain();
        const p = this.unitBaseCoords.get(fx.targetUid) || this.unitCoords.get(fx.targetUid);
        if (p) {
          const [ox, oy] = this._nextPopupOffset(fx.targetUid);
          this.vfx.spawnShieldRing(p.x, p.y, {
            color: '#74C0FC',
            sizeStart: 30,
            sizeEnd: 86,
            alpha: 0.68,
            life: 0.34,
            layer: 'fg',
          });
          this.vfx.spawnTextureEffect({
            texture: 'star_07',
            x: p.x + 14,
            y: p.y - 16,
            color: '#A5D8FF',
            sizeStart: 12,
            sizeEnd: 30,
            rotation: Math.random() * Math.PI,
            rotSpeed: 2.2,
            alpha: 0.72,
            life: 0.24,
            blend: 'lighter',
            layer: 'fg',
          });
          this._pushPopup(fx.targetUid, {
            x: p.x + ox,
            y: Math.max(26, p.y - 46 + oy),
            vy: -28,
            text: '+SHD',
            fontSize: 11.5,
            isCrit: false,
            isDot: true,
            color: '#A5D8FF',
            delay: 0,
            life: 0.58,
            maxLife: 0.58,
          });
        }
      } else if (fx.type === 'shieldBreak') {
        sfx?.playShieldBreak?.();
        const p = this.unitBaseCoords.get(fx.targetUid) || this.unitCoords.get(fx.targetUid);
        if (p) {
          this.vfx.spawnShieldShatter(p.x, p.y, 8);
          this.vfx.addShake(2.8, 0, 0);
        }
      } else if (fx.type === 'lightningArc') {
        if (typeof sfx?.playLightning === 'function') sfx.playLightning();
        const a = this.unitBaseCoords.get(fx.from) || this.unitCoords.get(fx.from);
        const b = this.unitBaseCoords.get(fx.to) || this.unitCoords.get(fx.to);
        if (a && b) {
          const geom = buildBoltPoints(a.x, a.y, b.x, b.y);
          pushCapped(this.bolts, {
            x1: a.x, y1: a.y, x2: b.x, y2: b.y,
            color: '#74C0FC',
            secondary: '#FFE066',
            pts: geom.pts,
            forks: geom.forks,
            refreshTimer: 0.045,
            life: 0.20, maxLife: 0.20,
          }, 6);
          this.vfx.spawnImpactBurst({
            x: b.x,
            y: b.y,
            palette: 'thunder',
            isCrit: false,
            heavy: false,
            dirX: b.x - a.x,
            dirY: b.y - a.y,
          });
        }
      } else if (fx.type === 'attackArc') {
        const attacker = this._findUnit(engine, fx.from);
        const target = this._findUnit(engine, fx.to);
        const a = this.unitBaseCoords.get(fx.from) || this.unitCoords.get(fx.from);
        const b = this.unitBaseCoords.get(fx.to) || this.unitCoords.get(fx.to);
        if (!a || !b) continue;

        const profile = classifyUnitCombat(attacker);
        const el = fx.element || 'physical';
        const pal = resolvePalette(profile.palette || el, 'greek');
        const isCrit = !!critByTarget.get(`${fx.from ?? ''}|${fx.to}`);

        if (profile.style === 'melee') {
          // TRUE MELEE 4-PHASE LUNGE-SLASH ANIMATION (ZERO FLOATING ORBS!)
          const anim = this._getAnim(fx.from);
          // Flush any previous in-flight lunge apex so rapid attacks never drop hits
          if (anim.lunge && !anim.lunge.impactFired) {
            this._fireMeleeApex(anim.lunge);
          }

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          // Dash 68-74% toward target, stopping just in front of their hitbox for clean readability
          const stopGap = (attacker?.isBossUnit ? 64 : 44) + (target?.isBossUnit ? 26 : 0);
          const travel = Math.max(dist * 0.52, Math.min(dist * 0.74, dist - stopGap));
          const apexX = a.x + (dx / dist) * travel;
          const apexY = a.y + (dy / dist) * travel;

          // Speed up slightly for ultra-high attack speed buffs so animation never lags cadence
          const speedScale = attacker && attacker.atkSpeed > 2.2 ? Math.min(1.65, attacker.atkSpeed / 2.0) : 1.0;

          anim.lunge = {
            elapsed: 0,
            speedScale,
            startX: a.x,
            startY: a.y,
            apexX,
            apexY,
            targetX: b.x,
            targetY: b.y,
            targetUid: fx.to,
            slashVariant: profile.slash || 'sword',
            slashStyle: profile.slash || 'sword',
            paletteKey: profile.palette || el,
            heavy: !!profile.heavy || (el === 'war' && isCrit),
            isCrit,
            isBoss: !!attacker?.isBossUnit,
            flip: ((attacker?.hitCount || 0) % 2) === 1,
            impactFired: false,
            afterimageMarks: [false, false, false],
            dustLaunchFired: false,
            dustLandFired: false,
            spriteKey: attacker ? (attacker.side === 'player' ? attacker.def.id : attacker.sprite) : null,
            unitSize: attacker?.isBossUnit ? 120 : (attacker?.side === 'player' ? 62 : 68),
          };

          // Phase 1 Wind-up spark glint at weapon shoulder
          this.vfx.spawnTextureEffect({
            texture: 'star_07',
            x: a.x - (dx / dist) * 14,
            y: a.y - 10,
            color: pal.core,
            sizeStart: 16,
            sizeEnd: 38,
            rotation: Math.random() * Math.PI,
            rotSpeed: 4.5,
            alpha: 0.85,
            life: 0.11,
            blend: 'lighter',
            layer: 'fg',
          });

          // Delay matching damage popup briefly so numbers pop right at blade impact!
          meleeDelayByTarget.set(`${fx.from ?? ''}|${fx.to}`, (WINDUP_DUR + DASH_DUR * 0.88) / speedScale);
        } else {
          // RANGED / CASTER ATTACK: Cast Rune + Glowing Additive Bolt / Lightning!
          const anim = this._getAnim(fx.from);
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          anim.castTimer = 0.18;
          anim.castDirX = dx / len;
          anim.castDirY = dy / len;

          // Rotating Kenney magic cast rune behind caster
          this.vfx.spawnCastRune({
            x: a.x,
            y: a.y,
            palette: pal,
            size: attacker?.isBossUnit ? 132 : 76,
            texture: profile.rune || 'magic_02',
            life: 0.30,
          });

          if (profile.bolt === 'lightning' || el === 'thunder') {
            if (typeof sfx?.playLightning === 'function') sfx.playLightning();
            const geom = buildBoltPoints(a.x, a.y, b.x, b.y);
            pushCapped(this.bolts, {
              x1: a.x, y1: a.y, x2: b.x, y2: b.y,
              color: pal.primary,
              secondary: pal.secondary,
              pts: geom.pts,
              forks: geom.forks,
              refreshTimer: 0.045,
              life: 0.21, maxLife: 0.21,
            }, 6);
            this.vfx.spawnImpactBurst({
              x: b.x,
              y: b.y,
              palette: pal,
              isCrit,
              heavy: !!profile.heavy,
              dirX: dx,
              dirY: dy,
            });
            this._triggerRecoil(fx.to, dx, dy, isCrit ? 15 : 9);
            if (isCrit) {
              this.vfx.addShake(5.0, dx, dy);
              this.vfx.triggerHitstop(34);
            }
          } else {
            const boltStyle = profile.bolt || 'orb';
            const travelLife = boltStyle === 'lance' ? 0.14 : 0.19;
            if (typeof sfx?.playCast === 'function') sfx.playCast(boltStyle);

            // Ranged launch muzzle flash (star_07 + 3 sparks)
            this.vfx.spawnTextureEffect({
              texture: 'star_07',
              x: a.x + (dx / len) * 20,
              y: a.y + (dy / len) * 20,
              color: pal.core,
              sizeStart: 22,
              sizeEnd: 46,
              rotation: Math.atan2(dy, dx),
              rotSpeed: 3.4,
              alpha: 0.90,
              life: 0.12,
              blend: 'lighter',
              layer: 'fg',
            });
            for (let sp = 0; sp < 3; sp++) {
              const sAng = Math.atan2(dy, dx) + (sp - 1) * 0.36 + (Math.random() - 0.5) * 0.14;
              this.vfx.spawnTrailParticle(
                a.x + Math.cos(sAng) * 22,
                a.y + Math.sin(sAng) * 22,
                sp === 1 ? pal.core : pal.primary,
                2.5,
                'streak'
              );
            }

            const projSize = boltStyle === 'solar' ? 9
              : boltStyle === 'eldritch' ? 8
              : boltStyle === 'orb' ? 7
              : 6.5;
            pushCapped(this.projectiles, {
              x1: a.x, y1: a.y, x2: b.x, y2: b.y,
              arcH: boltStyle === 'lance' ? -6 : (-16 - Math.random() * 12),
              boltStyle,
              palette: pal,
              targetUid: fx.to,
              isCrit,
              heavy: !!profile.heavy,
              size: projSize,
              life: travelLife,
              maxLife: travelLife,
              trailTimer: 0.02,
              spin: Math.random() * Math.PI * 2,
            }, 10);
            projDelayByTarget.set(`${fx.from ?? ''}|${fx.to}`, travelLife);
          }
        }
      } else if (fx.type === 'damageText') {
        const p = this.unitBaseCoords.get(fx.targetUid) || this.unitCoords.get(fx.targetUid);
        if (p) {
          const delayKey = `${fx.attackerUid ?? ''}|${fx.targetUid}`;
          const meleeDelay = !fx.isDot && !fx.isDodge && meleeDelayByTarget.has(delayKey)
            ? meleeDelayByTarget.get(delayKey)
            : 0;
          const projDelay = !fx.isDot && !fx.isDodge && projDelayByTarget.has(delayKey)
            ? projDelayByTarget.get(delayKey)
            : 0;
          const hitDelay = Math.max(meleeDelay, projDelay);

          const isBlocked = !fx.isDodge && !fx.isExecute && (fx.isBlocked || fx.amount <= 0);

          if (fx.isExecute) {
            this.triggerCameraFocus(p.x, p.y, 1.07, 0.30, 0.16);
            this.vfx.spawnInkSlash({
              x: p.x,
              y: p.y,
              angle: -0.4,
              variant: 'heavy',
              palette: 'underworld',
              scale: 1.35,
              isCrit: true,
            });
            this.vfx.spawnImpactBurst({
              x: p.x,
              y: p.y,
              palette: 'underworld',
              isCrit: true,
              isExecute: true,
              heavy: true,
            });
            this.vfx.triggerHitstop(48, { force: true });
            this.vfx.addShake(8.0, 1, 0);
          } else if (isBlocked) {
            const targetAnim = this._getAnim(fx.targetUid);
            if (projDelay === 0) targetAnim.shieldFlashTimer = 0.14;
            // Subtle translucent cyan shield ring pulse on blocked/shield-absorbed hits
            this.vfx.spawnTextureEffect({
              texture: 'circle_02',
              x: p.x,
              y: p.y,
              color: '#74C0FC',
              sizeStart: 36,
              sizeEnd: 82,
              alpha: 0.58,
              life: 0.24,
              delay: hitDelay,
              blend: 'lighter',
              layer: 'fg',
            });
          } else if (!fx.isDot && fx.amount > 0 && hitDelay === 0) {
            // Non-melee, non-projectile direct impact (e.g. AoE / Cleave / TidalWave / Thorns)
            this.spawnLocalImpact(p, fx.element || 'war', fx.isCrit);
            this._triggerRecoil(fx.targetUid, 1, 0, fx.isCrit ? 13 : 7);
          }

          const text = fx.isDodge ? pick('閃避!', 'DODGE!')
            : fx.isExecute ? (fx.amount > 0 ? pick(`處決 ${fx.amount}!`, `EXEC ${fx.amount}!`) : pick('處決!', 'EXECUTE!'))
            : isBlocked ? pick('格擋', 'BLOCK')
            : (fx.isCrit ? `${fx.amount}!` : `${fx.amount}`);
          const color = fx.isDodge ? '#66D9E8'
            : fx.isExecute ? '#DA77F2'
            : isBlocked ? '#74C0FC'
            : fx.isDot ? (fx.element === 'solar' ? '#FFA94D' : '#69DB7C')
            : fx.isCrit ? '#FFE066'
            : fx.element === 'eldritch' ? '#38D9A9' : '#FFFFFF';
          const amt = fx.amount || 0;
          const fontSize = isBlocked ? 12.5
            : fx.isDot ? 12
            : fx.isExecute ? 26
            : fx.isCrit ? (amt >= 220 ? 28 : amt >= 110 ? 25 : 22)
            : (amt >= 220 ? 22 : amt >= 110 ? 19 : amt >= 55 ? 16.5 : 14.5);
          const popupLife = isBlocked ? 0.62 : (fx.isDot ? 0.50 : (fx.isCrit ? 0.94 : 0.78));
          const [ox, oy] = this._nextPopupOffset(fx.targetUid);
          const blockOffX = isBlocked ? -16 : 0;
          const blockOffY = isBlocked ? -10 : 0;
          this._pushPopup(fx.targetUid, {
            x: p.x + ox + blockOffX,
            y: Math.max(26, p.y - 46 + oy + blockOffY),
            vy: isBlocked ? -34 : (fx.isCrit ? -68 : (fx.isDot ? -26 : -44)),
            text,
            fontSize,
            isCrit: !isBlocked && (fx.isCrit || fx.isExecute),
            isDot: !!fx.isDot,
            color: (fx.isCrit && !fx.isExecute && !isBlocked) ? '#FFE066' : color,
            delay: hitDelay,
            life: popupLife,
            maxLife: popupLife,
          });
          if (isBlocked) {
            this._queueSfx(hitDelay, () => {
              const animRef = this.unitAnim.get(fx.targetUid);
              if (animRef) animRef.shieldFlashTimer = 0.14;
              sfx?.playBlock?.();
            });
          } else if (!fx.isDot && !fx.isDodge && fx.amount > 0) {
            if (projDelay > 0) {
              this._queueSfx(projDelay, () => sfx?.playHit?.(fx.combo || 1, fx.isCrit));
            } else if (meleeDelay === 0) {
              sfx?.playHit?.(fx.combo || 1, fx.isCrit);
            }
          }
        }
      } else if (fx.type === 'snapBurst') {
        // [SPACE] SOLAR SUPERNOVA / HERALD SNAP — 4-Layer Dark-Mythic Cadence!
        if (sfx) sfx.playSnap();
        if (typeof sfx?.duckBgm === 'function') sfx.duckBgm(0.4, 0.45);
        this.triggerCameraFocus(this.canvas.width * 0.54, this.canvas.height * 0.5, 1.09, 0.42, 0.22);
        const snapPalKey = fx.style === 'solar' ? 'egypt'
          : fx.style === 'order' ? 'order'
          : fx.style === 'eldritch' ? 'cthulhu'
          : 'greek';
        const snapPal = resolvePalette(snapPalKey);
        const runeTex = fx.style === 'eldritch' ? 'magic_02'
          : fx.style === 'thunder' ? 'magic_05'
          : 'magic_04';

        this.screenFlash = 0.30;
        this.screenFlashColor = snapPal.primary;

        this.vfx.spawnFloorDecal({
          x: this.canvas.width * 0.52,
          y: this.canvas.height * 0.54,
          radius: 145,
          kind: fx.style === 'eldritch' ? 'poison' : (fx.style === 'solar' ? 'scorch' : 'snap'),
          color: snapPal.primary,
          life: 4.0,
        });

        // Center-arena 4-layer cadence (rotating magic circle -> wide 0.62s sweeping shockwave -> 55ms hitstop -> ember storm)
        this.vfx.spawnSpellBurst({
          x: this.canvas.width * 0.52,
          y: this.canvas.height * 0.50,
          palette: snapPal,
          radius: 230,
          runeTexture: runeTex,
          withEmbers: true,
          withSmoke: fx.style === 'eldritch',
          emberCount: 18,
          hitstopMs: 55,
          shake: 11,
          ringLife: 0.62,
          ringScale: 3.1,
        });

        // Secondary sweeping shockwave echo across the enemy half
        this.vfx.spawnTextureEffect({
          texture: 'circle_02',
          x: this.canvas.width * 0.56,
          y: this.canvas.height * 0.50,
          color: snapPal.primary,
          sizeStart: 95,
          sizeEnd: 690,
          alpha: 0.62,
          life: 0.58,
          delay: 0.08,
          blend: 'lighter',
          layer: 'bg',
        });

        // Golden ally shield-flash rings when Prometheus (solar) or Ma'at (order) grants team shields!
        if (fx.style === 'solar' || fx.style === 'order') {
          for (const ally of engine.allies.filter(a => a.alive && !a.def?.isRelicTile)) {
            const ap = this.unitBaseCoords.get(ally.uid) || this.unitCoords.get(ally.uid);
            if (!ap) continue;
            this.vfx.spawnShieldRing(ap.x, ap.y, {
              color: '#FFD43B',
              sizeStart: 28,
              sizeEnd: 96,
              alpha: 0.82,
              life: 0.44,
              delay: 0.05,
              layer: 'fg',
            });
          }
        }

        for (const e of engine.enemies.filter(x => x.alive)) {
          const ep = this.unitBaseCoords.get(e.uid) || this.unitCoords.get(e.uid);
          if (ep) {
            const sx1 = ep.x + (Math.random() - 0.5) * 34;
            const geom = buildBoltPoints(sx1, 0, ep.x, ep.y);
            pushCapped(this.bolts, {
              x1: sx1,
              y1: 0,
              x2: ep.x,
              y2: ep.y,
              color: snapPal.primary,
              secondary: snapPal.secondary,
              pts: geom.pts,
              forks: geom.forks,
              refreshTimer: 0.045,
              life: 0.28,
              maxLife: 0.28,
            }, 6);
            this.vfx.spawnImpactBurst({
              x: ep.x,
              y: ep.y,
              palette: snapPal,
              isCrit: true,
              heavy: true,
              dirX: 1,
              dirY: 0,
            });
            this._triggerRecoil(e.uid, 1, 0, 18);
          }
        }
      }
    }
  }

  _stepUnitAnimations(engine, dt) {
    if (dt <= 0) return;

    for (const [uid, anim] of this.unitAnim.entries()) {
      // 1. Damped spring recoil back to 0
      if (Math.abs(anim.recoilX) > 0.05 || Math.abs(anim.recoilVx) > 0.5 || Math.abs(anim.recoilY) > 0.05 || Math.abs(anim.recoilVy) > 0.5) {
        const k = 280;
        const c = 22;
        anim.recoilVx += (-k * anim.recoilX - c * anim.recoilVx) * dt;
        anim.recoilVy += (-k * anim.recoilY - c * anim.recoilVy) * dt;
        anim.recoilX += anim.recoilVx * dt;
        anim.recoilY += anim.recoilVy * dt;
        if (Math.abs(anim.recoilX) < 0.1 && Math.abs(anim.recoilVx) < 0.8) { anim.recoilX = 0; anim.recoilVx = 0; }
        if (Math.abs(anim.recoilY) < 0.1 && Math.abs(anim.recoilVy) < 0.8) { anim.recoilY = 0; anim.recoilVy = 0; }
      }
      if (anim.squashTimer > 0) anim.squashTimer = Math.max(0, anim.squashTimer - dt);
      if (anim.flashTimer > 0) anim.flashTimer = Math.max(0, anim.flashTimer - dt);
      if (anim.shieldFlashTimer > 0) anim.shieldFlashTimer = Math.max(0, anim.shieldFlashTimer - dt);
      if (anim.castTimer > 0) anim.castTimer = Math.max(0, anim.castTimer - dt);

      // 2. 4-Phase Melee Dash-Lunge State Machine
      const lg = anim.lunge;
      if (lg) {
        lg.elapsed += dt * (lg.speedScale || 1.0);
        const dashEnd = WINDUP_DUR + DASH_DUR;

        // Dust puff on lunge launch
        if (!lg.dustLaunchFired && lg.elapsed >= WINDUP_DUR) {
          lg.dustLaunchFired = true;
          this.vfx.spawnDustPuff(lg.startX, lg.startY + lg.unitSize * 0.40, lg.isBoss ? 1.45 : 0.95);
        }

        // Spawn 3 pantheon-tinted portrait afterimages during Dash-Lunge phase
        if (lg.elapsed >= WINDUP_DUR && lg.elapsed <= dashEnd) {
          const dashProg = (lg.elapsed - WINDUP_DUR) / DASH_DUR;
          const marks = [0.22, 0.52, 0.82];
          for (let m = 0; m < marks.length; m++) {
            if (!lg.afterimageMarks[m] && dashProg >= marks[m]) {
              lg.afterimageMarks[m] = true;
              const eProg = easeOutCubic(dashProg);
              const ax = lg.startX + (lg.apexX - lg.startX) * eProg;
              const ay = lg.startY + (lg.apexY - lg.startY) * eProg - Math.sin(dashProg * Math.PI) * 14;
              const pal = resolvePalette(lg.paletteKey);
              pushCapped(this.afterimages, {
                x: ax,
                y: ay,
                size: lg.unitSize,
                spriteKey: lg.spriteKey,
                color: pal.primary,
                life: 0.18,
                maxLife: 0.18,
              }, 14);
            }
          }
        }

        // Fire apex slash & impact cleanly at end of Dash-Lunge!
        if (!lg.impactFired && lg.elapsed >= dashEnd) {
          this._fireMeleeApex(lg);
        }

        // Dust puff on landing back at base tile
        if (!lg.dustLandFired && lg.elapsed >= TOTAL_LUNGE_DUR - 0.02) {
          lg.dustLandFired = true;
          this.vfx.spawnDustPuff(lg.startX, lg.startY + lg.unitSize * 0.40, lg.isBoss ? 1.2 : 0.78);
        }

        if (lg.elapsed >= TOTAL_LUNGE_DUR) {
          anim.lunge = null;
        }
      }
    }

    // Update dash afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
  }

  _computeUnitTransform(u, base, engine) {
    const anim = this.unitAnim.get(u.uid);
    const breath = Math.sin(engine.time * 4.5 + u.r * 2 + u.c) * 0.032;
    let x = base.x;
    let y = base.y;
    let groundY = base.y;
    let scaleX = 1 + breath;
    let scaleY = 1 - breath;
    let rot = 0;
    let isLunging = false;

    if (anim) {
      // 4-phase melee lunge transform (Wind-up -> Dash -> 45ms Apex Hold -> Spring Return)
      const lg = anim.lunge;
      if (lg) {
        isLunging = true;
        const dx = lg.apexX - lg.startX;
        const dy = lg.apexY - lg.startY;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;
        const sign = nx >= 0 ? 1 : -1;

        if (lg.elapsed < WINDUP_DUR) {
          // Phase 1: Wind-up pull-back + squash
          const p = easeOutCubic(lg.elapsed / WINDUP_DUR);
          x -= nx * 15 * p;
          y -= ny * 6 * p;
          groundY = y;
          scaleX *= (1 - 0.10 * p);
          scaleY *= (1 + 0.11 * p);
          rot = -sign * 0.11 * p;
        } else if (lg.elapsed < WINDUP_DUR + DASH_DUR) {
          // Phase 2: Dash-Lunge rapid ease-out with forward stretch
          const p = (lg.elapsed - WINDUP_DUR) / DASH_DUR;
          const e = easeOutCubic(p);
          const pullStart = 1 - Math.min(1, p * 3.5);
          x = lg.startX - nx * 15 * pullStart + dx * e;
          groundY = lg.startY - ny * 6 * pullStart + dy * e;
          y = groundY - Math.sin(p * Math.PI) * 16;
          scaleX *= (1 + 0.15 * Math.sin(p * Math.PI));
          scaleY *= (1 - 0.10 * Math.sin(p * Math.PI));
          rot = sign * (0.14 * Math.sin(p * Math.PI));
        } else if (lg.elapsed < WINDUP_DUR + DASH_DUR + APEX_HOLD_DUR) {
          // Phase 3: 45ms Apex Contact Hold while slash slices through target
          const p = (lg.elapsed - (WINDUP_DUR + DASH_DUR)) / APEX_HOLD_DUR;
          x = lg.apexX;
          groundY = lg.apexY;
          y = lg.apexY;
          const settle = 1 - p;
          scaleX *= (1 + 0.06 * settle);
          scaleY *= (1 - 0.05 * settle);
          rot = sign * (0.08 * settle);
        } else {
          // Phase 4: Elastic Spring Return to altar tile
          const p = (lg.elapsed - (WINDUP_DUR + DASH_DUR + APEX_HOLD_DUR)) / RETURN_DUR;
          const e = easeOutBack(p);
          x = lg.apexX + (lg.startX - lg.apexX) * e;
          groundY = lg.apexY + (lg.startY - lg.apexY) * e;
          y = groundY - Math.sin(p * Math.PI) * 7;
          const settle = Math.sin(p * Math.PI);
          scaleX *= (1 - 0.05 * settle);
          scaleY *= (1 + 0.06 * settle);
        }
      } else if (anim.castTimer > 0) {
        // Ranged cast lift & subtle lean
        const p = anim.castTimer / 0.18;
        const pulse = Math.sin(p * Math.PI);
        x += anim.castDirX * 7 * pulse;
        y -= 6 * pulse;
        scaleX *= (1 + 0.06 * pulse);
        scaleY *= (1 + 0.06 * pulse);
      }

      // Target knockback recoil & hit-squash
      x += anim.recoilX;
      y += anim.recoilY;
      groundY += anim.recoilY;
      if (anim.squashTimer > 0) {
        const sp = anim.squashTimer / 0.16;
        scaleX *= (1 - 0.14 * sp);
        scaleY *= (1 + 0.16 * sp);
      }
    }

    return { x, y, groundY, scaleX, scaleY, rot, isLunging };
  }

  render(engine, rawDt) {
    const frozen = this.vfx.stepHitstop(rawDt);

    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    const dt = frozen ? 0 : rawDt * this.getTimeScale();

    if (this.camHoldTimer > 0) {
      this.camHoldTimer = Math.max(0, this.camHoldTimer - rawDt);
    } else if (engine.bossTelegraphTimer > 0 && engine.bossTelegraphMax > 0) {
      // Subtle micro camera zoom-in (1.0 -> 1.055) during Boss DreamCollapse telegraph!
      const teleProg = Math.max(0, Math.min(1, 1 - engine.bossTelegraphTimer / engine.bossTelegraphMax));
      this.targetZoom = 1.0 + 0.055 * teleProg;
      this.targetCamX = this.canvas.width * 0.5;
      this.targetCamY = this.canvas.height * 0.5;
    } else {
      this.targetZoom = 1.0;
      this.targetCamX = this.canvas.width * 0.5;
      this.targetCamY = this.canvas.height * 0.5;
    }
    const lerp = Math.min(1, rawDt * 7.5);
    this.camZoom += (this.targetZoom - this.camZoom) * lerp;
    this.camX += (this.targetCamX - this.camX) * lerp;
    this.camY += (this.targetCamY - this.camY) * lerp;

    // Step dt-synced SFX queue (respects hitstop / pause / 2x speed!)
    if (dt > 0 && this.sfxQueue.length > 0) {
      for (let i = this.sfxQueue.length - 1; i >= 0; i--) {
        const q = this.sfxQueue[i];
        q.delay -= dt;
        if (q.delay <= 0) {
          this.sfxQueue.splice(i, 1);
          q.fn();
        }
      }
    }

    const w = this.canvas.width;
    const h = this.canvas.height;
    const realm = engine.waveDef.realm || (engine.waveDef.isBoss ? 'cthulhu' : 'greek');

    // Step animations and VFX layers
    this._stepUnitAnimations(engine, dt);
    this.vfx.update(dt);
    this.vfx.updateAmbients(realm, w, h, dt);

    const ctx = this.ctx;

    // Directional damped-spring screen shake
    const shakeOff = this.vfx.updateShake(rawDt);
    const sx = shakeOff.x;
    const sy = shakeOff.y;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -this.camY);

    // 1. Illustrated Biome Arena Backdrop
    const bgImg = getArenaBg(engine.waveDef.realm || (engine.waveDef.isBoss ? 'cthulhu' : 'greek'));
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      ctx.drawImage(bgImg, -30, -20, w + 60, h + 40);
      const glaze = ctx.createRadialGradient(w * 0.5, h * 0.5, 100, w * 0.5, h * 0.5, w * 0.65);
      glaze.addColorStop(0, 'rgba(20, 11, 12, 0.22)');
      glaze.addColorStop(1, 'rgba(14, 7, 9, 0.72)');
      ctx.fillStyle = glaze;
      ctx.fillRect(-30, -20, w + 60, h + 40);
    } else {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.65);
      grad.addColorStop(0, engine.waveDef.isBoss ? '#223338' : '#452D29');
      grad.addColorStop(1, engine.waveDef.isBoss ? '#131621' : '#241516');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle low-alpha center tick marks at top & bottom (let the illustrated mosaic arena breathe!)
    const tickColor = engine.waveDef.isBoss ? 'rgba(56, 217, 169, 0.28)' : 'rgba(255, 212, 59, 0.22)';
    const midX = w * 0.53;
    ctx.save();
    ctx.strokeStyle = tickColor;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(midX, 16);
    ctx.lineTo(midX, 34);
    ctx.moveTo(midX, h - 34);
    ctx.lineTo(midX, h - 16);
    ctx.stroke();
    ctx.fillStyle = tickColor;
    ctx.beginPath();
    ctx.moveTo(midX, 38); ctx.lineTo(midX + 4, 42); ctx.lineTo(midX, 46); ctx.lineTo(midX - 4, 42); ctx.closePath();
    ctx.moveTo(midX, h - 46); ctx.lineTo(midX + 4, h - 42); ctx.lineTo(midX, h - 38); ctx.lineTo(midX - 4, h - 42); ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Realm-specific ambient atmosphere & Olympus brazier firelight
    this.vfx.renderAmbients(ctx, w, h);

    // Boss DreamCollapse perspective-squashed floor rune & contracting danger ring
    if (engine.bossTelegraphTimer > 0 && engine.bossTelegraphMax > 0) {
      const bossUnit = engine.enemies.find(e => e.alive && e.isBossUnit);
      const bp = bossUnit ? (this.unitBaseCoords.get(bossUnit.uid) || this.getPos(bossUnit)) : { x: w * 0.78, y: h * 0.5 };
      const teleProg = Math.max(0, Math.min(1, 1 - engine.bossTelegraphTimer / engine.bossTelegraphMax));
      const runeTex = getTintedTexture('magic_02', '#FA5252');
      const zones = [
        { x: bp.x, y: bp.y + 42, r: 155, alpha: 0.68 },
        { x: w * 0.28, y: h * 0.52, r: 195, alpha: 0.42 },
      ];
      for (const z of zones) {
        ctx.save();
        ctx.translate(z.x, z.y);
        ctx.scale(1, 0.46);
        if (runeTex) {
          ctx.save();
          ctx.rotate(engine.time * 0.9);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = z.alpha * (0.65 + 0.35 * Math.sin(engine.time * 10));
          const sz = z.r * 2.1;
          ctx.drawImage(runeTex, -sz * 0.5, -sz * 0.5, sz, sz);
          ctx.restore();
        }
        // Static outer crimson danger boundary
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = z.alpha * 0.72;
        ctx.strokeStyle = '#140B0C';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(0, 0, z.r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#FA5252';
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(0, 0, z.r, 0, Math.PI * 2); ctx.stroke();

        // Contracting danger ring (outerR -> 0 as progress hits 1.0)
        const innerR = Math.max(4, z.r * (1 - teleProg));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.75 + 0.25 * teleProg;
        ctx.strokeStyle = '#FFE3E3';
        ctx.lineWidth = 3.5 + teleProg * 2.5;
        ctx.beginPath(); ctx.arc(0, 0, innerR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    // Ethereal Center Constellation Star-Chart (drawn BEHIND units — zero clutter, pure mythic aura!)
    if (this.zodiacStarMap) {
      this.zodiacStarMap.life -= rawDt;
      if (this.zodiacStarMap.life <= 0) {
        this.zodiacStarMap = null;
      } else {
        const zm = this.zodiacStarMap;
        const chart = ZODIAC_CONSTELLATIONS[zm.id] || ZODIAC_CONSTELLATIONS.leo;
        const age = zm.maxLife - zm.life;
        const fadeIn = Math.min(1, age / 0.28);
        const fadeOut = Math.min(1, zm.life / 0.65);
        const env = Math.min(fadeIn, fadeOut);
        const cx = w * 0.52;
        const cy = h * 0.49;
        const radius = 152 * (0.90 + 0.14 * (age / zm.maxLife));

        ctx.save();
        const aura = ctx.createRadialGradient(cx, cy, 12, cx, cy, radius * 1.25);
        aura.addColorStop(0, zm.color);
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = env * 0.16;
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(cx, cy, radius * 1.25, 0, Math.PI * 2); ctx.fill();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(age * 0.12);
        ctx.globalAlpha = env * 0.16;
        ctx.strokeStyle = zm.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 10]);
        ctx.beginPath(); ctx.arc(0, 0, radius * 1.06, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        ctx.globalAlpha = env * 0.38;
        ctx.strokeStyle = zm.color;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const [aIdx, bIdx] of chart.edges) {
          const sa = chart.stars[aIdx];
          const sb = chart.stars[bIdx];
          ctx.moveTo(cx + sa[0] * radius, cy + sa[1] * radius);
          ctx.lineTo(cx + sb[0] * radius, cy + sb[1] * radius);
        }
        ctx.stroke();

        for (let i = 0; i < chart.stars.length; i++) {
          const sxp = cx + chart.stars[i][0] * radius;
          const syp = cy + chart.stars[i][1] * radius;
          const rStar = i === 0 ? 7.5 : 5.2;
          ctx.globalAlpha = env * 0.30;
          ctx.fillStyle = zm.color;
          ctx.beginPath(); ctx.arc(sxp, syp, rStar * 1.7, 0, Math.PI * 2); ctx.fill();

          ctx.globalAlpha = env * 0.72;
          ctx.fillStyle = '#FFF9DB';
          ctx.beginPath();
          ctx.moveTo(sxp, syp - rStar);
          ctx.lineTo(sxp + rStar * 0.30, syp - rStar * 0.30);
          ctx.lineTo(sxp + rStar, syp);
          ctx.lineTo(sxp + rStar * 0.30, syp + rStar * 0.30);
          ctx.lineTo(sxp, syp + rStar);
          ctx.lineTo(sxp - rStar * 0.30, syp + rStar * 0.30);
          ctx.lineTo(sxp - rStar, syp);
          ctx.lineTo(sxp - rStar * 0.30, syp - rStar * 0.30);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Background VFX Layer (Ground Magic Runes & Shockwave Rings drawn BEHIND units!)
    this.vfx.renderBackground(ctx);

    // 1.8 Crisp Portrait Motion-Trail Ghosts during Melee Dashes (drawn behind active units)
    for (const ai of this.afterimages) {
      const ratio = Math.max(0, Math.min(1, ai.life / ai.maxLife));
      const img = ai.spriteKey ? getPortraitImage(ai.spriteKey) : null;
      if (!img || !img.complete || img.naturalWidth <= 0) continue;
      const scale = 0.84 + 0.10 * ratio;
      const sz = ai.size * scale;
      const rad = Math.max(8, Math.round(12 * scale));

      ctx.save();
      ctx.translate(ai.x, ai.y);

      ctx.save();
      roundRect(ctx, -sz / 2, -sz / 2, sz, sz, rad);
      ctx.clip();
      ctx.globalAlpha = ratio * 0.34;
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();

      ctx.globalAlpha = ratio * 0.35;
      roundRect(ctx, -sz / 2, -sz / 2, sz, sz, rad);
      ctx.strokeStyle = ai.color;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Render Units (Y-depth sorted, with actively lunging attackers drawn on top for crisp overlap!)
    const drawList = [...engine.allies, ...engine.enemies]
      .filter(u => u.alive)
      .sort((a, b) => {
        const aLunging = this.unitAnim.get(a.uid)?.lunge ? 1 : 0;
        const bLunging = this.unitAnim.get(b.uid)?.lunge ? 1 : 0;
        if (aLunging !== bLunging) return aLunging - bLunging;
        return this.getPos(a).y - this.getPos(b).y;
      });

    for (const u of drawList) {
      const base = this.getPos(u);
      this.unitBaseCoords.set(u.uid, base);
      const tf = this._computeUnitTransform(u, base, engine);
      const { x, y, groundY, scaleX, scaleY, rot } = tf;
      this.unitCoords.set(u.uid, { x, y });

      const size = u.isBossUnit ? 120 : (u.side === 'player' ? 62 : 68);
      const anim = this.unitAnim.get(u.uid);

      // Ground Shadow (tucked cleanly above HP bar, scales & fades subtly while airborne during hops!)
      const hopLift = Math.max(0, groundY - y);
      const shScale = Math.max(0.68, 1 - hopLift * 0.014);
      const shAlpha = Math.max(0.28, 0.55 - hopLift * 0.012);
      ctx.save();
      ctx.fillStyle = `rgba(10, 4, 6, ${shAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, groundY + size * 0.44, size * 0.44 * shScale, size * 0.12 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const key = u.side === 'player' ? u.def.id : u.sprite;
      const img = getPortraitImage(key);

      ctx.save();
      ctx.translate(x, y);
      if (rot !== 0) ctx.rotate(rot);
      ctx.scale(scaleX, scaleY);

      ctx.save();
      roundRect(ctx, -size / 2, -size / 2, size, size, 12);
      ctx.clip();
      ctx.fillStyle = '#2D1B1A';
      ctx.fillRect(-size / 2, -size / 2, size, size);
      if (img && img.complete && img.naturalWidth > 0) ctx.drawImage(img, -size / 2, -size / 2, size, size);
      // Strict apex-synced hit flash (rely on anim.flashTimer, never premature u.hitFlash!)
      const flashStrength = anim?.flashTimer ? (anim.flashTimer / 0.15) * 0.74 : 0;
      if (flashStrength > 0.04) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.76, flashStrength)})`;
        ctx.fillRect(-size / 2, -size / 2, size, size);
      }
      if (u.slowTimer > 0) {
        ctx.fillStyle = 'rgba(102, 217, 232, 0.24)';
        ctx.fillRect(-size / 2, -size / 2, size, size);
      }
      // Diegetic Hex/Rounded Shield Barrier glass sheen clipped to card
      if (u.shield > 0) {
        const sPulse = 0.10 + 0.05 * Math.sin(engine.time * 4.5 + u.c);
        const sFlash = anim?.shieldFlashTimer ? (anim.shieldFlashTimer / 0.14) * 0.45 : 0;
        ctx.fillStyle = sFlash > 0.02
          ? `rgba(231, 245, 255, ${(sPulse + sFlash).toFixed(3)})`
          : `rgba(116, 192, 252, ${sPulse.toFixed(3)})`;
        ctx.fillRect(-size / 2, -size / 2, size, size);
        // Subtle diagonal sheen band
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(227, 250, 252, ${(0.08 + sPulse * 0.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(-size * 0.5, -size * 0.15);
        ctx.lineTo(-size * 0.15, -size * 0.5);
        ctx.lineTo(size * 0.18, -size * 0.5);
        ctx.lineTo(-size * 0.5, size * 0.18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      roundRect(ctx, -size / 2, -size / 2, size, size, 12);
      ctx.strokeStyle = u.def?.isRelicTile ? '#38D9A9'
        : u.isBossUnit ? (engine.bossTelegraphTimer > 0 ? '#FA5252' : '#38D9A9')
        : (u.side === 'player' ? (u.taunt ? '#74C0FC' : '#FFD43B') : '#FA5252');
      ctx.lineWidth = u.isBossUnit ? 5 : 3.5;
      ctx.stroke();
      ctx.strokeStyle = '#140B0C';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Diegetic energy barrier rim outside unit frame when shielded
      if (u.shield > 0) {
        const sFlash = anim?.shieldFlashTimer ? (anim.shieldFlashTimer / 0.14) : 0;
        const rimAlpha = Math.min(1, 0.72 + 0.18 * Math.sin(engine.time * 5 + u.r) + sFlash * 0.28);
        ctx.save();
        roundRect(ctx, -size / 2 - 3, -size / 2 - 3, size + 6, size + 6, 14);
        ctx.globalAlpha = rimAlpha;
        ctx.strokeStyle = sFlash > 0.15 ? '#FFFFFF' : (u.side === 'player' && u.shield > u.maxHp * 0.22 ? '#FFE066' : '#74C0FC');
        ctx.lineWidth = 2.4 + sFlash * 1.4;
        ctx.stroke();
        ctx.restore();
      }

      // Diegetic living status VFX (zero shadowBlur!)
      if (u.burnStacks > 0) {
        const fTex = getTintedTexture('fire_01', '#FF922B');
        if (fTex) {
          const flick = 0.85 + 0.15 * Math.sin(engine.time * 16 + u.c * 2.1);
          const fSz = (u.isBossUnit ? 30 : 20) * flick;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.78;
          ctx.drawImage(fTex, -fSz * 0.5, -size * 0.5 - fSz * 0.62, fSz, fSz);
          ctx.restore();
        }
      }
      if (u.poisonStacks > 0) {
        ctx.save();
        ctx.strokeStyle = '#69DB7C';
        ctx.lineWidth = 1.4;
        for (let bIdx = 0; bIdx < 2; bIdx++) {
          const cyc = (engine.time * 1.3 + bIdx * 0.5 + u.r * 0.3) % 1;
          const bxP = (bIdx === 0 ? -1 : 1) * (size * 0.24) + Math.sin(engine.time * 4 + bIdx) * 3;
          const byP = -size * 0.15 - cyc * (size * 0.42);
          ctx.globalAlpha = (1 - cyc) * 0.82;
          ctx.beginPath();
          ctx.arc(bxP, byP, 2.4 + (1 - cyc) * 1.6, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (u.slowTimer > 0) {
        // 2 crisp bottom-corner ice crystal triangles
        ctx.save();
        const hs = size * 0.5;
        ctx.fillStyle = '#A5D8FF';
        ctx.strokeStyle = '#140B0C';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-hs - 2, hs - 12); ctx.lineTo(-hs + 8, hs + 2); ctx.lineTo(-hs - 4, hs + 2); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(hs + 2, hs - 12); ctx.lineTo(hs + 4, hs + 2); ctx.lineTo(hs - 8, hs + 2); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      if (u.vulnerable > 1.05) {
        // Pulsing crimson corner L-brackets
        const hs = size * 0.5 + 3.5;
        const bl = 9;
        const vp = 0.62 + 0.36 * Math.sin(engine.time * 9 + u.c);
        ctx.save();
        ctx.globalAlpha = vp;
        ctx.strokeStyle = '#FA5252';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-hs, -hs + bl); ctx.lineTo(-hs, -hs); ctx.lineTo(-hs + bl, -hs);
        ctx.moveTo(hs - bl, -hs); ctx.lineTo(hs, -hs); ctx.lineTo(hs, -hs + bl);
        ctx.moveTo(-hs, hs - bl); ctx.lineTo(-hs, hs); ctx.lineTo(-hs + bl, hs);
        ctx.moveTo(hs - bl, hs); ctx.lineTo(hs, hs); ctx.lineTo(hs, hs - bl);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      if (u.isBossUnit && u.ability?.type === 'DreamCollapse' && engine.bossTelegraphTimer > 0) {
        const tw = 160, th = 15;
        const tx = base.x - tw / 2, ty = base.y - size / 2 - 25;
        const prog = 1 - (engine.bossTelegraphTimer / engine.bossTelegraphMax);
        ctx.fillStyle = '#140B0C';
        roundRect(ctx, tx - 2, ty - 2, tw + 4, th + 4, 5); ctx.fill();
        ctx.fillStyle = '#E03131';
        roundRect(ctx, tx, ty, tw * Math.max(0.05, prog), th, 3); ctx.fill();
        ctx.font = `900 10.5px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFF5EA';
        ctx.fillText(pick(
          `夢境坍縮 ${engine.bossTelegraphTimer.toFixed(1)}s [SPACE斷招!]`,
          `Dream Collapse ${engine.bossTelegraphTimer.toFixed(1)}s [SPACE!]`
        ), base.x, ty + th / 2);
        ctx.textBaseline = 'alphabetic';
      }

      if (u.stunTimer > 0) {
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(x, y - size * 0.52 - 5, 18, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const badges = [];
      if (u.burnStacks > 0) badges.push({ txt: pick(`灼${u.burnStacks}`, `B${u.burnStacks}`), bg: '#E8590C' });
      if (u.poisonStacks > 0) badges.push({ txt: pick(`毒${u.poisonStacks}`, `P${u.poisonStacks}`), bg: '#2F9E44' });
      if (u.slowTimer > 0) badges.push({ txt: pick('霜', 'ICE'), bg: '#15AABF' });
      if (u.vulnerable > 1.05) badges.push({ txt: pick('易傷', 'VUL'), bg: '#C92A2A' });
      if (badges.length > 0) {
        let bxOff = base.x - size / 2 + 2;
        const byTop = base.y - size / 2 + 3;
        ctx.font = `800 9px ${FONT_UI}`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        for (const b of badges.slice(0, 3)) {
          const bw2 = ctx.measureText(b.txt).width + 6;
          ctx.fillStyle = b.bg;
          roundRect(ctx, bxOff, byTop, bw2, 13, 3); ctx.fill();
          ctx.strokeStyle = '#140B0C'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = '#FFF';
          ctx.fillText(b.txt, bxOff + 3, byTop + 2);
          bxOff += bw2 + 2;
        }
        ctx.textBaseline = 'alphabetic';
      }

      // Anchor HP bar & nameplate cleanly to altar base tile; dim to 0.36 while lunging so it never looks orphaned!
      const bw = u.isBossUnit ? 160 : 88;
      const bh = u.isBossUnit ? 17 : 13;
      const bx = base.x - bw / 2;
      const by = base.y + size * 0.5 + 7;

      ctx.save();
      if (tf.isLunging) ctx.globalAlpha = 0.36;

      ctx.fillStyle = '#140B0C';
      roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 5); ctx.fill();
      ctx.fillStyle = '#2B1A1B';
      roundRect(ctx, bx, by, bw, bh, 3); ctx.fill();

      const hpPct = Math.max(0, Math.min(1, u.hp / u.maxHp));
      // Task 005: Smooth delayed white damage trail so every hit visibly carves the HP bar!
      const prevTrail = this.hpTrails.has(u.uid) ? this.hpTrails.get(u.uid) : hpPct;
      const nextTrail = prevTrail > hpPct ? Math.max(hpPct, prevTrail - dt * 0.42) : hpPct;
      this.hpTrails.set(u.uid, nextTrail);

      if (nextTrail > hpPct + 0.003) {
        ctx.fillStyle = '#FFF3BF';
        roundRect(ctx, bx, by, Math.max(4, bw * nextTrail), bh, 3); ctx.fill();
      }
      ctx.fillStyle = u.side === 'player' ? '#2F9E44' : '#E03131';
      if (hpPct > 0) { roundRect(ctx, bx, by, Math.max(4, bw * hpPct), bh, 3); ctx.fill(); }

      // Segmented HP ticks (every 1000 HP for high-HP enemies, 250 HP for mid units)
      const segStep = u.maxHp >= 12000 ? 3000 : u.maxHp >= 2500 ? 1000 : u.maxHp >= 800 ? 250 : 0;
      if (segStep > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(20, 11, 12, 0.55)';
        ctx.lineWidth = 1.25;
        for (let v = segStep; v < u.maxHp; v += segStep) {
          const tx = bx + bw * (v / u.maxHp);
          ctx.beginPath();
          ctx.moveTo(tx, by + 1);
          ctx.lineTo(tx, by + bh - 1);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (u.shield > 0) {
        ctx.fillStyle = '#74C0FC';
        ctx.fillRect(bx, by, bw * Math.min(1, u.shield / u.maxHp), 3.5);
      }

      const fmtHp = (v) => v >= 10000 ? `${(v / 1000).toFixed(1)}k` : `${Math.ceil(v)}`;
      const hpStr = u.shield > 0 ? `${fmtHp(u.hp)}/${fmtHp(u.maxHp)} +${Math.ceil(u.shield)}` : `${fmtHp(u.hp)}/${fmtHp(u.maxHp)}`;
      ctx.font = u.isBossUnit ? `800 11px ${FONT_UI}` : `800 9.5px ${FONT_UI}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#140B0C'; ctx.lineWidth = 3;
      ctx.strokeText(hpStr, base.x, by + bh * 0.5 + 0.5);
      ctx.fillStyle = u.shield > 0 ? '#E7F5FF' : '#FFFFFF';
      ctx.fillText(hpStr, base.x, by + bh * 0.5 + 0.5);

      // Clamp nameplate cleanly against unit card width + 18px to prevent neighbor collisions
      ctx.textBaseline = 'alphabetic';
      ctx.font = `800 11px ${FONT_UI}`;
      ctx.strokeStyle = '#140B0C'; ctx.lineWidth = 3.5;
      const starTxt = (u.side === 'player' && u.star > 1) ? ` ${'★'.repeat(u.star)}` : '';
      const rawLabel = u.side === 'player' ? `${locUnitName(u.def)}${starTxt}` : u.name;
      const maxLabelW = u.isBossUnit ? (size + 52) : (size + 18);
      const label = truncateLabel(ctx, rawLabel, maxLabelW);
      ctx.strokeText(label, base.x, by + bh + 11);
      ctx.fillStyle = u.side === 'player' ? '#FFF3BF' : '#FFC9C9';
      ctx.fillText(label, base.x, by + bh + 11);
      ctx.restore();
    }

    // 3. Upgraded Ranged Projectiles (Ranged/Caster units ONLY — glowing additive trails + Kenney halo!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        // Elemental Kenney impact burst on arrival!
        this.vfx.spawnImpactBurst({
          x: pr.x2,
          y: pr.y2,
          palette: pr.palette,
          isCrit: pr.isCrit,
          heavy: pr.heavy || pr.boltStyle === 'solar',
          dirX: pr.x2 - pr.x1,
          dirY: pr.y2 - pr.y1,
        });
        if (pr.boltStyle === 'solar') {
          this.vfx.spawnTextureEffect({
            texture: 'fire_01',
            x: pr.x2,
            y: pr.y2,
            color: pr.palette.secondary,
            sizeStart: 30,
            sizeEnd: 82,
            alpha: 0.72,
            life: 0.28,
            blend: 'lighter',
            layer: 'fg',
          });
        }
        if (pr.targetUid) {
          this._triggerRecoil(pr.targetUid, pr.x2 - pr.x1, pr.y2 - pr.y1, pr.isCrit ? 14 : 8);
        }
        if (pr.isCrit) {
          this.vfx.addShake(4.8, pr.x2 - pr.x1, pr.y2 - pr.y1);
          this.vfx.triggerHitstop(34);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      const t = 1 - pr.life / pr.maxLife;
      const evalPt = (u) => {
        const mx = (pr.x1 + pr.x2) * 0.5;
        const my = (pr.y1 + pr.y2) * 0.5 + pr.arcH;
        const inv = 1 - u;
        return {
          x: inv * inv * pr.x1 + 2 * inv * u * mx + u * u * pr.x2,
          y: inv * inv * pr.y1 + 2 * inv * u * my + u * u * pr.y2,
        };
      };
      const head = evalPt(t);
      const mid = evalPt(Math.max(0, t - 0.10));
      const tail = evalPt(Math.max(0, t - 0.24));
      const ang = Math.atan2(head.y - mid.y, head.x - mid.x);
      const pal = pr.palette;

      // Periodic trailing ember / wisp particles along curved Bezier flight path
      pr.trailTimer = (pr.trailTimer || 0) - dt;
      if (pr.trailTimer <= 0) {
        pr.trailTimer = 0.032;
        this.vfx.spawnTrailParticle(
          head.x,
          head.y,
          pr.boltStyle === 'solar' ? '#FFA94D' : pal.primary,
          pr.size * 0.34,
          pr.boltStyle === 'lance' ? 'streak' : 'dot'
        );
      }
      pr.spin = (pr.spin || 0) + dt * 9.5;

      ctx.save();
      // Glowing additive ribbon trail
      ctx.globalCompositeOperation = 'lighter';
      const trailGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      trailGrad.addColorStop(0, 'rgba(255,255,255,0)');
      trailGrad.addColorStop(0.55, pal.secondary);
      trailGrad.addColorStop(1, pal.core);
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = pr.size * 1.15;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.quadraticCurveTo(mid.x, mid.y, head.x, head.y);
      ctx.stroke();

      // Kenney halo texture around projectile head (+ spinning magic_05 halo for solar/eldritch orbs!)
      const halo = getTintedTexture(pr.boltStyle === 'lance' ? 'spark_01' : 'circle_05', pal.primary);
      if (halo) {
        const hs = pr.size * 5.2;
        ctx.save();
        ctx.translate(head.x, head.y);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.72;
        ctx.drawImage(halo, -hs * 0.5, -hs * 0.5, hs, hs);
        ctx.restore();
      }
      if (pr.boltStyle === 'solar' || pr.boltStyle === 'eldritch') {
        const mHalo = getTintedTexture('magic_05', pr.boltStyle === 'solar' ? '#FFE066' : pal.secondary);
        if (mHalo) {
          const ms = pr.size * 4.4;
          ctx.save();
          ctx.translate(head.x, head.y);
          ctx.rotate(pr.spin);
          ctx.globalAlpha = 0.62;
          ctx.drawImage(mHalo, -ms * 0.5, -ms * 0.5, ms, ms);
          ctx.restore();
        }
      }

      if (pr.boltStyle === 'lance') {
        // Piercing starlight arrow / Gungnir lance silhouette
        ctx.translate(head.x, head.y);
        ctx.rotate(ang);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.96;
        ctx.fillStyle = '#140B0C';
        ctx.beginPath();
        ctx.moveTo(15, 0); ctx.lineTo(-10, -5.5); ctx.lineTo(-5, 0); ctx.lineTo(-10, 5.5);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.moveTo(13, 0); ctx.lineTo(-8, -3.5); ctx.lineTo(-4, 0); ctx.lineTo(-8, 3.5);
        ctx.closePath(); ctx.fill();

        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = pal.core;
        ctx.beginPath();
        ctx.ellipse(2, 0, 7, 2.0, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Dark-ink rimmed mythic energy bolt + blazing white core
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#140B0C';
        ctx.beginPath(); ctx.arc(head.x, head.y, pr.size * 1.15, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = pal.primary;
        ctx.beginPath(); ctx.arc(head.x, head.y, pr.size * 0.88, 0, Math.PI * 2); ctx.fill();

        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = pal.core;
        ctx.beginPath(); ctx.arc(head.x, head.y, pr.size * 0.48, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 4. 20Hz Stepped Forking Lightning Bolts (7-seg trunk + 2 forks + endpoint flare_01 blooms!)
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) { this.bolts.splice(i, 1); continue; }
      const ratio = b.life / b.maxLife;
      b.refreshTimer = (b.refreshTimer ?? 0) - dt;
      if (!b.pts || b.refreshTimer <= 0) {
        const geom = buildBoltPoints(b.x1, b.y1, b.x2, b.y2);
        b.pts = geom.pts;
        b.forks = geom.forks;
        b.refreshTimer = 0.045;
      }
      const pts = b.pts;
      const forks = b.forks || [];

      const traceAll = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        for (const fk of forks) {
          ctx.moveTo(fk[0].x, fk[0].y);
          for (let j = 1; j < fk.length; j++) ctx.lineTo(fk[j].x, fk[j].y);
        }
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer dark-ink backing for clarity on bright backgrounds
      ctx.globalAlpha = ratio * 0.62;
      ctx.strokeStyle = '#140B0C';
      ctx.lineWidth = 6.2;
      traceAll();
      ctx.stroke();

      // Additive pantheon electric aura
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ratio * 0.90;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 4.2;
      traceAll();
      ctx.stroke();

      // Blazing white inner arc
      ctx.globalAlpha = ratio * 0.98;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.75;
      traceAll();
      ctx.stroke();

      // Endpoint flare_01 blooms
      const flare = getTintedTexture('flare_01', b.secondary || b.color);
      if (flare) {
        const fs = 42 * (0.65 + 0.35 * ratio);
        ctx.globalAlpha = ratio * 0.85;
        ctx.drawImage(flare, b.x1 - fs * 0.38, b.y1 - fs * 0.38, fs * 0.76, fs * 0.76);
        ctx.drawImage(flare, b.x2 - fs * 0.52, b.y2 - fs * 0.52, fs * 1.04, fs * 1.04);
      }
      ctx.restore();
    }

    // 5. Foreground VFX Engine Layer (Hades Thick-Ink Slash Arcs + Kenney Impacts + Sparks + Flipbooks!)
    this.vfx.renderForeground(ctx);

    // 6. Floating Combat Popups (staggered per target & synchronized with melee / ranged impact!)
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      if (pop.delay > 0) {
        pop.delay -= dt;
        continue;
      }
      pop.life -= dt;
      if (pop.life <= 0) { this.popups.splice(i, 1); continue; }
      pop.y += pop.vy * dt;
      if (pop.isCrit) pop.vy += 85 * dt;
      ctx.save();
      const age = 1 - (pop.life / pop.maxLife);
      const popScale = age < 0.14 ? (1.0 + (pop.isCrit ? 0.34 : 0.16) * Math.sin((age / 0.14) * Math.PI)) : 1.0;
      ctx.globalAlpha = pop.isCrit
        ? Math.min(1, (pop.life / pop.maxLife) * 2.2)
        : Math.min(1, (pop.life / pop.maxLife) * 1.45);
      ctx.translate(pop.x, pop.y);
      ctx.scale(popScale, popScale);
      const fs = pop.fontSize || (pop.isCrit ? 22 : pop.isDot ? 12 : 15);
      if (pop.isCrit) {
        // Subtle dark/gold radial halo behind crit numbers for instant readability
        const hR = fs * 1.45;
        const hg = ctx.createRadialGradient(0, -fs * 0.25, 2, 0, -fs * 0.25, hR);
        hg.addColorStop(0, pop.color === '#DA77F2' ? 'rgba(218, 119, 242, 0.42)' : 'rgba(255, 212, 59, 0.44)');
        hg.addColorStop(0.55, 'rgba(20, 11, 12, 0.36)');
        hg.addColorStop(1, 'rgba(20, 11, 12, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, -fs * 0.25, hR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = pop.isCrit ? `900 ${fs}px ${FONT_DISPLAY}` : `800 ${fs}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#140B0C';
      ctx.lineWidth = pop.isCrit ? 6.0 : (pop.isDot ? 2.8 : 4);
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();

    // Pulsing Crimson Edge Vignette during Boss DreamCollapse Telegraph
    if (engine.bossTelegraphTimer > 0 && engine.bossTelegraphMax > 0) {
      const teleProg = Math.max(0, Math.min(1, 1 - engine.bossTelegraphTimer / engine.bossTelegraphMax));
      const pulse = 0.22 + teleProg * 0.18 + Math.sin(engine.time * (7 + teleProg * 7)) * 0.09;
      const edge = 56;
      const outer = `rgba(224, 49, 49, ${pulse.toFixed(3)})`;
      const inner = 'rgba(224, 49, 49, 0)';
      ctx.save();
      const gTop = ctx.createLinearGradient(0, 0, 0, edge);
      gTop.addColorStop(0, outer); gTop.addColorStop(1, inner);
      ctx.fillStyle = gTop; ctx.fillRect(0, 0, w, edge);

      const gBot = ctx.createLinearGradient(0, h, 0, h - edge);
      gBot.addColorStop(0, outer); gBot.addColorStop(1, inner);
      ctx.fillStyle = gBot; ctx.fillRect(0, h - edge, w, edge);

      const gLeft = ctx.createLinearGradient(0, 0, edge, 0);
      gLeft.addColorStop(0, outer); gLeft.addColorStop(1, inner);
      ctx.fillStyle = gLeft; ctx.fillRect(0, 0, edge, h);

      const gRight = ctx.createLinearGradient(w, 0, w - edge, 0);
      gRight.addColorStop(0, outer); gRight.addColorStop(1, inner);
      ctx.fillStyle = gRight; ctx.fillRect(w - edge, 0, edge, h);
      ctx.restore();
    }

    // Soft 4-edge Madness vignette gradient (>=70% Corruption) — cleanly respects canvas border-radius: 16px!
    if (engine.corruption >= 70) {
      const pulse = 0.28 + Math.sin(engine.time * 5) * 0.09;
      const edge = 44;
      const outer = `rgba(32, 201, 151, ${pulse.toFixed(3)})`;
      const inner = 'rgba(32, 201, 151, 0)';
      ctx.save();
      const gTop = ctx.createLinearGradient(0, 0, 0, edge);
      gTop.addColorStop(0, outer);
      gTop.addColorStop(1, inner);
      ctx.fillStyle = gTop;
      ctx.fillRect(0, 0, w, edge);

      const gBot = ctx.createLinearGradient(0, h, 0, h - edge);
      gBot.addColorStop(0, outer);
      gBot.addColorStop(1, inner);
      ctx.fillStyle = gBot;
      ctx.fillRect(0, h - edge, w, edge);

      const gLeft = ctx.createLinearGradient(0, 0, edge, 0);
      gLeft.addColorStop(0, outer);
      gLeft.addColorStop(1, inner);
      ctx.fillStyle = gLeft;
      ctx.fillRect(0, 0, edge, h);

      const gRight = ctx.createLinearGradient(w, 0, w - edge, 0);
      gRight.addColorStop(0, outer);
      gRight.addColorStop(1, inner);
      ctx.fillStyle = gRight;
      ctx.fillRect(w - edge, 0, edge, h);
      ctx.restore();
    }

    if (this.screenFlash > 0) {
      this.screenFlash = Math.max(0, this.screenFlash - rawDt * 1.4);
      ctx.save();
      ctx.globalAlpha = this.screenFlash * 0.35;
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Sleek Top-Center Zodiac Activation Banner (stays cleanly in y=14..50 above all units!)
    if (this.zodiacBanner) {
      this.zodiacBanner.life -= rawDt;
      if (this.zodiacBanner.life <= 0) {
        this.zodiacBanner = null;
      } else {
        const zb = this.zodiacBanner;
        const age = zb.maxLife - zb.life;
        const fadeIn = Math.min(1, age / 0.16);
        const fadeOut = Math.min(1, zb.life / 0.32);
        const alpha = Math.min(fadeIn, fadeOut);
        const slideY = 14 - (1 - fadeIn) * 18;
        const label = zb.kind === 'reinforce'
          ? `⚠ ${zb.name} · ${zb.effect}`
          : pick(`✦ ${zb.name}發動 · ${zb.effect}`, `✦ ${zb.name} · ${zb.effect}`);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 14.5px ${FONT_DISPLAY}`;
        const tw = Math.min(w - 60, ctx.measureText(label).width + 44);
        const bx = (w - tw) * 0.5;
        const bh = 34;
        ctx.fillStyle = '#140B0C';
        roundRect(ctx, bx - 3, slideY - 3, tw + 6, bh + 6, 19); ctx.fill();
        ctx.fillStyle = 'rgba(38, 23, 24, 0.94)';
        roundRect(ctx, bx, slideY, tw, bh, 17); ctx.fill();
        ctx.strokeStyle = zb.color;
        ctx.lineWidth = 2.6;
        roundRect(ctx, bx, slideY, tw, bh, 17); ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = zb.color;
        ctx.fillText(label, w * 0.5, slideY + bh * 0.5 + 0.5);
        ctx.restore();
      }
    }
  }
}
