// Modular Commercial-Grade 2D VFX & Acting Juice Engine (v0.6)
// Zero-dependency Canvas2D ES module powering:
// - Eager Kenney CC0 Particle Pack texture preloader + offscreen source-in tint cache
// - 4 Pantheon Palettes (Olympus Gold / Bifrost Frost-Lightning / Solar Duat Amber / Eldritch Abyss)
// - Hades-style 3-layer thick-ink melee slash arcs (sword / heavy / claw / spear)
// - pixelfx-inspired hitstop director + directional damped-spring screen shake
// - Multi-layer spell burst cadence (ground rune -> shockwave -> additive core -> embers/smoke)
// - Modular Flipbook / SpriteSheet player API ready for future HD sprite sheets

export const VFX_TEXTURE_PATHS = {
  slash_01: './assets/vfx/slash_01.webp',
  slash_02: './assets/vfx/slash_02.webp',
  slash_03: './assets/vfx/slash_03.webp',
  scratch_01: './assets/vfx/scratch_01.webp',
  spark_01: './assets/vfx/spark_01.webp',
  spark_04: './assets/vfx/spark_04.webp',
  flare_01: './assets/vfx/flare_01.webp',
  star_07: './assets/vfx/star_07.webp',
  star_08: './assets/vfx/star_08.webp',
  magic_02: './assets/vfx/magic_02.webp',
  magic_04: './assets/vfx/magic_04.webp',
  magic_05: './assets/vfx/magic_05.webp',
  circle_02: './assets/vfx/circle_02.webp',
  circle_05: './assets/vfx/circle_05.webp',
  fire_01: './assets/vfx/fire_01.webp',
  smoke_04: './assets/vfx/smoke_04.webp',
};

export const PANTHEON_PALETTES = {
  greek: {
    id: 'greek',
    primary: '#FFE066',
    secondary: '#FF922B',
    core: '#FFF9DB',
    ink: '#140B0C',
  },
  norse: {
    id: 'norse',
    primary: '#74C0FC',
    secondary: '#22B8CF',
    core: '#E7F5FF',
    ink: '#140B0C',
  },
  egypt: {
    id: 'egypt',
    primary: '#FFC078',
    secondary: '#F76707',
    core: '#FFF4E6',
    ink: '#140B0C',
  },
  cthulhu: {
    id: 'cthulhu',
    primary: '#DA77F2',
    secondary: '#20C997',
    core: '#F3D9FA',
    ink: '#140B0C',
  },
  enemy: {
    id: 'enemy',
    primary: '#DA77F2',
    secondary: '#20C997',
    core: '#F3D9FA',
    ink: '#140B0C',
  },
  vessel: {
    id: 'vessel',
    primary: '#FFE066',
    secondary: '#20C997',
    core: '#FFF9DB',
    ink: '#140B0C',
  },
};

const ELEMENT_PALETTES = {
  war: { id: 'war', primary: '#FF8787', secondary: '#FF6B6B', core: '#FFF5F5', ink: '#140B0C' },
  behemoth: { id: 'behemoth', primary: '#FFA94D', secondary: '#E8590C', core: '#FFF4E6', ink: '#140B0C' },
  solar: PANTHEON_PALETTES.egypt,
  forge: { id: 'forge', primary: '#FFD43B', secondary: '#F76707', core: '#FFF9DB', ink: '#140B0C' },
  thunder: { id: 'thunder', primary: '#FFE066', secondary: '#74C0FC', core: '#FFFFFF', ink: '#140B0C' },
  frost: PANTHEON_PALETTES.norse,
  tempest: { id: 'tempest', primary: '#4DABF7', secondary: '#22B8CF', core: '#E7F5FF', ink: '#140B0C' },
  underworld: { id: 'underworld', primary: '#DA77F2', secondary: '#9C36B5', core: '#F8F0FC', ink: '#140B0C' },
  eldritch: PANTHEON_PALETTES.cthulhu,
  plague: { id: 'plague', primary: '#69DB7C', secondary: '#2F9E44', core: '#EBFBEE', ink: '#140B0C' },
  lunar: { id: 'lunar', primary: '#D0BFFF', secondary: '#74C0FC', core: '#F3F0FF', ink: '#140B0C' },
  charm: { id: 'charm', primary: '#FAA2C1', secondary: '#F06595', core: '#FFF0F6', ink: '#140B0C' },
  order: { id: 'order', primary: '#74C0FC', secondary: '#FFE066', core: '#E7F5FF', ink: '#140B0C' },
  arcane: { id: 'arcane', primary: '#91A7FF', secondary: '#FFE066', core: '#EDF2FF', ink: '#140B0C' },
  chronos: { id: 'chronos', primary: '#66D9E8', secondary: '#FFD43B', core: '#E3FAFC', ink: '#140B0C' },
  trickster: { id: 'trickster', primary: '#63E6BE', secondary: '#DA77F2', core: '#E6FCF5', ink: '#140B0C' },
  bastion: { id: 'bastion', primary: '#FFD43B', secondary: '#74C0FC', core: '#FFF9DB', ink: '#140B0C' },
  wild: { id: 'wild', primary: '#8CE99A', secondary: '#FCC419', core: '#EBFBEE', ink: '#140B0C' },
  physical: PANTHEON_PALETTES.greek,
};

export function resolvePalette(pantheonOrElement, fallback = 'greek') {
  if (pantheonOrElement && typeof pantheonOrElement === 'object' && pantheonOrElement.primary) {
    return pantheonOrElement;
  }
  if (typeof pantheonOrElement === 'string') {
    if (PANTHEON_PALETTES[pantheonOrElement]) return PANTHEON_PALETTES[pantheonOrElement];
    if (ELEMENT_PALETTES[pantheonOrElement]) return ELEMENT_PALETTES[pantheonOrElement];
  }
  return PANTHEON_PALETTES[fallback] || PANTHEON_PALETTES.greek;
}

const HAS_DOM = typeof document !== 'undefined' && typeof Image !== 'undefined';

// Eager texture store + offscreen tinted cache
const rawTextureCache = new Map();
const tintedTextureCache = new Map();
const MAX_TINT_CACHE = 180;

export function getRawVfxTexture(key) {
  if (!HAS_DOM || !VFX_TEXTURE_PATHS[key]) return null;
  if (!rawTextureCache.has(key)) {
    const img = new Image();
    img.src = VFX_TEXTURE_PATHS[key];
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    rawTextureCache.set(key, img);
  }
  return rawTextureCache.get(key);
}

export function preloadVfxTextures() {
  if (!HAS_DOM) return;
  for (const key of Object.keys(VFX_TEXTURE_PATHS)) {
    getRawVfxTexture(key);
  }
}

export function getTintedTexture(key, hexColor = '#FFFFFF') {
  if (!HAS_DOM) return null;
  const img = getRawVfxTexture(key);
  if (!img || !img.complete || img.naturalWidth === 0) return null;

  const normColor = (hexColor || '#FFFFFF').toUpperCase();
  if (normColor === '#FFFFFF' || normColor === '#FFF') return img;

  const cacheKey = `${key}|${normColor}`;
  if (tintedTextureCache.has(cacheKey)) {
    return tintedTextureCache.get(cacheKey);
  }

  try {
    const w = img.naturalWidth || 256;
    const h = img.naturalHeight || 256;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (!octx) return img;
    octx.drawImage(img, 0, 0, w, h);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = normColor;
    octx.fillRect(0, 0, w, h);
    octx.globalCompositeOperation = 'source-over';

    if (tintedTextureCache.size >= MAX_TINT_CACHE) {
      const oldestKey = tintedTextureCache.keys().next().value;
      tintedTextureCache.delete(oldestKey);
    }
    tintedTextureCache.set(cacheKey, off);
    return off;
  } catch {
    return img;
  }
}

function pushCapped(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t) {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function easeOutQuad(t) {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c);
}

const CAPS = {
  BG_SPRITES: 14,
  FG_SPRITES: 26,
  INK_SLASHES: 8,
  PARTICLES: 108,
  FLIPBOOKS: 8,
  DECALS: 14,
  AMBIENTS: 28,
};

// Normalized coordinates of the 4 main courtyard fire bowls in arena_greek.jpg
// (mapped through battleCanvas bgRect: x = -30, y = -20, w = cw + 60, h = ch + 40)
const GREEK_BRAZIER_NORM = [
  { nx: 0.395, ny: 0.120 },
  { nx: 0.605, ny: 0.120 },
  { nx: 0.335, ny: 0.862 },
  { nx: 0.665, ny: 0.862 },
];

export class VfxEngine {
  constructor() {
    preloadVfxTextures();
    this.reset();
  }

  reset() {
    this.bgSprites = [];
    this.fgSprites = [];
    this.inkSlashes = [];
    this.particles = [];
    this.flipbooks = [];
    this.decals = [];
    this.ambients = [];
    this.ambientRealm = null;
    this.ambientTime = 0;

    // pixelfx-inspired hitstop director
    this.hitstopTimer = 0;
    this.hitstopCooldown = 0;

    // Directional damped-spring screen shake
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeVx = 0;
    this.shakeVy = 0;
    this.shakeTrauma = 0;
  }

  // ==================== ACTING & JUICE DIRECTOR ====================

  /**
   * Brief impact freeze (35-55ms on crits/heavy skills/kills/Supernova).
   * Guarded by cooldown and hard cap (65ms) so high-speed combat stays silky smooth.
   */
  triggerHitstop(ms = 40, { force = false } = {}) {
    const sec = clamp(ms, 0, 65) / 1000;
    if (sec <= 0) return;
    if (!force && this.hitstopCooldown > 0) return;
    this.hitstopTimer = Math.max(this.hitstopTimer, sec);
    this.hitstopCooldown = force ? 0.08 : 0.16;
  }

  /**
   * Step hitstop timer using raw (unscaled) frame delta.
   * Returns true while frozen in hitstop.
   */
  stepHitstop(rawDt) {
    if (this.hitstopCooldown > 0) {
      this.hitstopCooldown = Math.max(0, this.hitstopCooldown - rawDt);
    }
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      return true;
    }
    return false;
  }

  /**
   * Directional damped-spring screen shake impulse along (dirX, dirY).
   * If dirX/dirY are omitted or 0, applies a balanced radial impulse.
   */
  addShake(intensity = 5, dirX = 0, dirY = 0) {
    const mag = clamp(intensity, 0, 14);
    if (mag <= 0) return;
    const len = Math.hypot(dirX, dirY);
    if (len > 0.001) {
      const nx = dirX / len;
      const ny = dirY / len;
      this.shakeVx += nx * mag * 26;
      this.shakeVy += ny * mag * 26;
    } else {
      const ang = Math.random() * Math.PI * 2;
      this.shakeVx += Math.cos(ang) * mag * 22;
      this.shakeVy += Math.sin(ang) * mag * 22;
    }
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + mag * 0.065);
  }

  updateShake(rawDt) {
    const step = Math.min(rawDt, 0.05);
    // Critically-damped spring back to origin
    const stiffness = 340;
    const damping = 24;
    const ax = -stiffness * this.shakeX - damping * this.shakeVx;
    const ay = -stiffness * this.shakeY - damping * this.shakeVy;
    this.shakeVx += ax * step;
    this.shakeVy += ay * step;
    this.shakeX += this.shakeVx * step;
    this.shakeY += this.shakeVy * step;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - step * 3.4);

    if (Math.abs(this.shakeX) < 0.05 && Math.abs(this.shakeVx) < 0.5) {
      this.shakeX = 0;
      this.shakeVx = 0;
    }
    if (Math.abs(this.shakeY) < 0.05 && Math.abs(this.shakeVy) < 0.5) {
      this.shakeY = 0;
      this.shakeVy = 0;
    }

    const jitter = this.shakeTrauma * this.shakeTrauma * 5.5;
    const ox = clamp(this.shakeX + (jitter > 0.1 ? (Math.random() - 0.5) * jitter : 0), -14, 14);
    const oy = clamp(this.shakeY + (jitter > 0.1 ? (Math.random() - 0.5) * jitter : 0), -14, 14);
    return { x: ox, y: oy };
  }

  // ==================== MODULAR FLIPBOOK / SPRITESHEET PLAYER ====================

  /**
   * Plays an arbitrary sprite sheet / flipbook animation (ready for paid HD sheets).
   */
  spawnFlipbook({
    image,
    x,
    y,
    cols = 4,
    rows = 4,
    totalFrames = null,
    fps = 24,
    scale = 1.0,
    rotation = 0,
    alpha = 1.0,
    blend = 'source-over',
    layer = 'fg',
    loop = false,
  }) {
    if (!image) return;
    const count = totalFrames || (cols * rows);
    pushCapped(this.flipbooks, {
      image,
      x,
      y,
      cols,
      rows,
      totalFrames: Math.max(1, count),
      fps: Math.max(1, fps),
      scale,
      rotation,
      alpha,
      blend,
      layer,
      loop,
      age: 0,
    }, CAPS.FLIPBOOKS);
  }

  // ==================== TEXTURED SPRITE STAMPS ====================

  spawnTextureEffect({
    texture,
    x,
    y,
    vx = 0,
    vy = 0,
    color = '#FFFFFF',
    sizeStart = 32,
    sizeEnd = 96,
    rotation = 0,
    rotSpeed = 0,
    alpha = 0.85,
    life = 0.28,
    delay = 0,
    blend = 'lighter',
    layer = 'fg',
    fadeInFrac = 0.15,
    scaleX = 1.0,
    scaleY = 1.0,
  }) {
    const arr = layer === 'bg' ? this.bgSprites : this.fgSprites;
    const cap = layer === 'bg' ? CAPS.BG_SPRITES : CAPS.FG_SPRITES;
    pushCapped(arr, {
      texture,
      x,
      y,
      vx,
      vy,
      color,
      sizeStart,
      sizeEnd,
      rotation,
      rotSpeed,
      alpha,
      life,
      maxLife: life,
      delay,
      blend,
      fadeInFrac,
      scaleX,
      scaleY,
    }, cap);
  }

  // ==================== HADES-STYLE THICK-INK SLASH ARCS ====================

  /**
   * Spawns a 3-layer Hades-style melee slash arc:
   * 1) Dark-ink outer outline (#140B0C)
   * 2) Saturated pantheon energy sweep
   * 3) Blazing white additive core + Kenney slash/spark overlay
   * Variants: 'sword' | 'heavy' | 'claw' | 'spear'
   */
  spawnInkSlash({
    x,
    y,
    angle = 0,
    variant = 'sword',
    palette = 'greek',
    scale = 1.0,
    flip = false,
    isCrit = false,
  }) {
    const pal = resolvePalette(palette);
    const critMult = isCrit ? 1.24 : 1.0;
    const life = variant === 'heavy' ? 0.24 : variant === 'spear' ? 0.17 : 0.20;
    const radius = (variant === 'heavy' ? 56 : variant === 'claw' ? 44 : variant === 'spear' ? 62 : 46) * scale * critMult;

    // For crescent arcs ('sword' / 'heavy'), shift origin back along the attack vector and apply a
    // bold ±25° diagonal cleave angle so the bright blade visibly slices right through the target's center.
    const isCrescent = variant === 'sword' || variant === 'heavy';
    const cleaveTilt = isCrescent ? (flip ? -1 : 1) * (25 * Math.PI / 180) : 0;
    const slashAngle = angle + cleaveTilt;
    const originX = isCrescent ? x - Math.cos(angle) * radius * 0.45 : x;
    const originY = isCrescent ? y - Math.sin(angle) * radius * 0.45 : y;

    pushCapped(this.inkSlashes, {
      x: originX,
      y: originY,
      angle: slashAngle,
      variant,
      palette: pal,
      radius,
      scale: scale * critMult,
      flip: flip ? -1 : 1,
      isCrit,
      life,
      maxLife: life,
    }, CAPS.INK_SLASHES);

    // Pair with crisp Kenney slash / scratch texture stamp for tactile texture detail
    if (variant === 'claw') {
      this.spawnTextureEffect({
        texture: 'scratch_01',
        x,
        y,
        color: pal.primary,
        sizeStart: radius * 1.45,
        sizeEnd: radius * 2.1,
        rotation: angle + (flip ? 0.35 : -0.35),
        rotSpeed: 0.4 * (flip ? -1 : 1),
        alpha: isCrit ? 0.95 : 0.80,
        life: 0.22,
        blend: 'lighter',
        layer: 'fg',
      });
    } else if (variant === 'spear') {
      this.spawnTextureEffect({
        texture: 'spark_01',
        x: x + Math.cos(angle) * 10,
        y: y + Math.sin(angle) * 10,
        color: pal.core,
        sizeStart: radius * 0.9,
        sizeEnd: radius * 1.85,
        rotation: angle,
        alpha: 0.9,
        life: 0.16,
        blend: 'lighter',
        layer: 'fg',
        scaleX: 1.55,
        scaleY: 0.65,
      });
    } else {
      const tex = variant === 'heavy' ? 'slash_02' : (Math.random() < 0.5 ? 'slash_01' : 'slash_03');
      const flipSign = flip ? -1 : 1;
      this.spawnTextureEffect({
        texture: tex,
        x: originX,
        y: originY,
        color: pal.primary,
        sizeStart: radius * 1.55,
        sizeEnd: radius * 2.25,
        rotation: slashAngle,
        rotSpeed: flipSign * (variant === 'heavy' ? 1.8 : 2.2),
        alpha: isCrit ? 0.92 : 0.72,
        life: life * 1.05,
        blend: 'lighter',
        layer: 'fg',
        scaleY: flipSign,
      });

      // Shed 4-6 tangential streak sparks peeling off the crescent arc on crits / heavy swings
      if (isCrit || variant === 'heavy') {
        const sparkCount = isCrit ? 6 : 4;
        const arcSpan = variant === 'heavy' ? 2.35 : 1.85;
        for (let i = 0; i < sparkCount; i++) {
          const u = (i + 0.5) / sparkCount;
          const localA = -arcSpan * 0.45 + arcSpan * 0.9 * u;
          const worldA = slashAngle + localA * flipSign;
          const px = originX + Math.cos(worldA) * radius * 0.96;
          const py = originY + Math.sin(worldA) * radius * 0.96;
          // Tangential sweep velocity + subtle outward peel
          const tx = -Math.sin(worldA) * flipSign;
          const ty = Math.cos(worldA) * flipSign;
          const spd = 115 + Math.random() * 145;
          const pLife = 0.20 + Math.random() * 0.14;
          pushCapped(this.particles, {
            x: px,
            y: py,
            vx: tx * spd + Math.cos(worldA) * 55,
            vy: ty * spd + Math.sin(worldA) * 55 - 12,
            color: i % 2 === 0 ? pal.core : pal.primary,
            size: isCrit ? 3.2 : 2.6,
            kind: 'streak',
            drag: 4.0,
            gravity: 30,
            life: pLife,
            maxLife: pLife,
          }, CAPS.PARTICLES);
        }
      }
    }
  }

  // ==================== IMPACT BURSTS & CAST RUNES ====================

  spawnCastRune({
    x,
    y,
    palette = 'greek',
    size = 76,
    texture = 'magic_02',
    life = 0.34,
  }) {
    const pal = resolvePalette(palette);
    this.spawnTextureEffect({
      texture,
      x,
      y,
      color: pal.primary,
      sizeStart: size * 0.65,
      sizeEnd: size * 1.2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: 2.1,
      alpha: 0.72,
      life,
      blend: 'lighter',
      layer: 'bg',
      fadeInFrac: 0.22,
    });
    this.spawnTextureEffect({
      texture: 'star_07',
      x,
      y,
      color: pal.core,
      sizeStart: size * 0.42,
      sizeEnd: size * 0.18,
      rotation: Math.random() * Math.PI,
      rotSpeed: -2.6,
      alpha: 0.85,
      life: life * 0.65,
      blend: 'lighter',
      layer: 'fg',
    });
  }

  spawnImpactBurst({
    x,
    y,
    palette = 'greek',
    isCrit = false,
    isExecute = false,
    heavy = false,
    dirX = 1,
    dirY = 0,
  }) {
    const pal = resolvePalette(palette);
    const scale = (heavy ? 1.25 : 1.0) * (isCrit ? 1.3 : 1.0);
    const baseAngle = Math.atan2(dirY, dirX);

    // 0. Crit / Execute subtle 2-frame RGB-split chromatic flare + additive bloom flash
    if (isCrit || isExecute) {
      const flareTex = isExecute ? 'star_07' : 'flare_01';
      this.spawnTextureEffect({
        texture: flareTex,
        x: x - 4,
        y,
        color: '#38D9A9',
        sizeStart: 38 * scale,
        sizeEnd: 92 * scale,
        rotation: 0.2,
        alpha: 0.42,
        life: 0.09,
        blend: 'lighter',
        layer: 'fg',
        fadeInFrac: 0.08,
      });
      this.spawnTextureEffect({
        texture: flareTex,
        x: x + 4,
        y,
        color: '#FF6B6B',
        sizeStart: 38 * scale,
        sizeEnd: 92 * scale,
        rotation: -0.2,
        alpha: 0.42,
        life: 0.09,
        blend: 'lighter',
        layer: 'fg',
        fadeInFrac: 0.08,
      });
      this.spawnTextureEffect({
        texture: 'circle_05',
        x,
        y,
        color: pal.core,
        sizeStart: 42,
        sizeEnd: 135,
        alpha: 0.52,
        life: 0.16,
        blend: 'lighter',
        layer: 'fg',
        fadeInFrac: 0.10,
      });
    }

    // 1. Blazing white core flare
    this.spawnTextureEffect({
      texture: isCrit ? 'star_07' : 'flare_01',
      x,
      y,
      color: pal.core,
      sizeStart: 32 * scale,
      sizeEnd: (isCrit ? 98 : 66) * scale,
      rotation: Math.random() * Math.PI,
      rotSpeed: isCrit ? 2.4 : 0.8,
      alpha: isCrit ? 0.96 : 0.80,
      life: isCrit ? 0.24 : 0.17,
      blend: 'lighter',
      layer: 'fg',
    });

    // 2. Pantheon-colored radial impact sparks
    this.spawnTextureEffect({
      texture: isCrit || heavy ? 'spark_04' : 'spark_01',
      x,
      y,
      color: pal.primary,
      sizeStart: 28 * scale,
      sizeEnd: 88 * scale,
      rotation: baseAngle + (Math.random() - 0.5) * 0.7,
      rotSpeed: (Math.random() - 0.5) * 1.4,
      alpha: isCrit ? 0.92 : 0.72,
      life: 0.22,
      blend: 'lighter',
      layer: 'fg',
    });

    // 3. Expanding shockwave ring on crits / heavy strikes
    if (isCrit || heavy) {
      this.spawnTextureEffect({
        texture: 'circle_02',
        x,
        y,
        color: pal.secondary,
        sizeStart: 22 * scale,
        sizeEnd: 112 * scale,
        alpha: 0.68,
        life: 0.28,
        blend: 'lighter',
        layer: 'bg',
      });
    }

    // 4. Directional velocity spark streaks
    const count = isCrit ? 7 : heavy ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.5;
      const ang = baseAngle + spread;
      const spd = (120 + Math.random() * 190) * (isCrit ? 1.25 : 1.0);
      pushCapped(this.particles, {
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 16,
        color: i === 0 ? pal.core : (i % 2 === 0 ? pal.primary : pal.secondary),
        size: isCrit ? 3.8 : 2.8,
        kind: 'streak',
        drag: 4.8,
        gravity: 40,
        life: 0.22 + Math.random() * 0.14,
        maxLife: 0.34,
      }, CAPS.PARTICLES);
    }
  }

  /**
   * Multi-Layer Spell Cadence for [SPACE] Herald Snap, Boss Casts, and Solar Detonations:
   * 1) Ground magic rune telegraph rotating
   * 2) Expanding shockwave ring & mythic starburst
   * 3) Blazing white core flare
   * 4) Drifting ember & smoke wisps
   */
  spawnSpellBurst({
    x,
    y,
    palette = 'greek',
    radius = 150,
    runeTexture = 'magic_04',
    withEmbers = true,
    withSmoke = false,
    emberCount = 12,
    hitstopMs = 0,
    shake = 0,
    ringLife = 0.38,
    ringScale = 2.2,
  }) {
    const pal = resolvePalette(palette);

    if (hitstopMs > 0) this.triggerHitstop(hitstopMs, { force: true });
    if (shake > 0) this.addShake(shake, 0, -1);

    // Layer 1: Ground magic rune circle (rotating behind units)
    this.spawnTextureEffect({
      texture: runeTexture,
      x,
      y,
      color: pal.primary,
      sizeStart: radius * 0.85,
      sizeEnd: radius * 2.05,
      rotation: Math.random() * Math.PI,
      rotSpeed: 1.5,
      alpha: 0.78,
      life: Math.max(0.52, ringLife),
      delay: 0,
      blend: 'lighter',
      layer: 'bg',
      fadeInFrac: 0.14,
    });

    // Layer 2: Crisp shockwave ring + starburst
    this.spawnTextureEffect({
      texture: 'circle_02',
      x,
      y,
      color: pal.secondary,
      sizeStart: radius * 0.32,
      sizeEnd: radius * ringScale,
      alpha: 0.78,
      life: ringLife,
      delay: 0.03,
      blend: 'lighter',
      layer: 'bg',
    });

    this.spawnTextureEffect({
      texture: 'star_08',
      x,
      y,
      color: pal.primary,
      sizeStart: radius * 0.45,
      sizeEnd: radius * 1.65,
      rotation: Math.random() * Math.PI,
      rotSpeed: -1.4,
      alpha: 0.82,
      life: 0.34,
      delay: 0.04,
      blend: 'lighter',
      layer: 'fg',
    });

    // Layer 3: Blazing white core flare
    this.spawnTextureEffect({
      texture: 'flare_01',
      x,
      y,
      color: pal.core,
      sizeStart: radius * 0.55,
      sizeEnd: radius * 1.35,
      rotation: Math.random() * Math.PI,
      alpha: 0.94,
      life: 0.26,
      delay: 0.04,
      blend: 'lighter',
      layer: 'fg',
    });

    // Layer 4: Drifting fire/smoke wisps + glowing embers
    if (withSmoke) {
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + Math.random() * 0.8;
        this.spawnTextureEffect({
          texture: 'smoke_04',
          x: x + Math.cos(ang) * 16,
          y: y + Math.sin(ang) * 16,
          vx: Math.cos(ang) * 48,
          vy: Math.sin(ang) * 48 - 22,
          color: pal.secondary,
          sizeStart: radius * 0.45,
          sizeEnd: radius * 1.05,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 1.2,
          alpha: 0.46,
          life: 0.56,
          delay: 0.06,
          blend: 'source-over',
          layer: 'fg',
        });
      }
    }

    if (withEmbers) {
      for (let i = 0; i < 2; i++) {
        const ang = Math.random() * Math.PI * 2;
        this.spawnTextureEffect({
          texture: 'fire_01',
          x: x + Math.cos(ang) * 18,
          y: y + Math.sin(ang) * 18,
          vx: Math.cos(ang) * 55,
          vy: -40 - Math.random() * 45,
          color: pal.secondary,
          sizeStart: radius * 0.38,
          sizeEnd: radius * 0.82,
          rotation: (Math.random() - 0.5) * 0.5,
          rotSpeed: (Math.random() - 0.5) * 1.1,
          alpha: 0.62,
          life: 0.46,
          delay: 0.05,
          blend: 'lighter',
          layer: 'fg',
        });
      }

      const n = Math.min(18, emberCount);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = 95 + Math.random() * 195;
        pushCapped(this.particles, {
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 28,
          color: i % 3 === 0 ? pal.core : (i % 2 === 0 ? pal.primary : pal.secondary),
          size: 3.2 + Math.random() * 2.2,
          kind: i % 2 === 0 ? 'diamond' : 'streak',
          drag: 2.6,
          gravity: -22,
          life: 0.38 + Math.random() * 0.26,
          maxLife: 0.64,
        }, CAPS.PARTICLES);
      }
    }
  }

  // ==================== HEAL & SHIELD FEEDBACK VFX (v0.7.0) ====================

  spawnHealSparkles(x, y, count = 3) {
    const offsets = [-18, 0, 18];
    for (let i = 0; i < count; i++) {
      const ox = (offsets[i % offsets.length] || 0) + (Math.random() - 0.5) * 10;
      const oy = 10 + (Math.random() - 0.5) * 16;
      const life = 0.48 + Math.random() * 0.20;
      pushCapped(this.particles, {
        x: x + ox,
        y: y + oy,
        vx: (Math.random() - 0.5) * 18,
        vy: -52 - Math.random() * 34,
        color: i % 2 === 0 ? '#51CF66' : '#B2F2BB',
        size: 3.4 + Math.random() * 1.4,
        kind: 'diamond',
        drag: 1.6,
        gravity: -18,
        life,
        maxLife: life,
      }, CAPS.PARTICLES);
    }
  }

  spawnShieldRing(x, y, {
    color = '#74C0FC',
    sizeStart = 30,
    sizeEnd = 88,
    alpha = 0.72,
    life = 0.34,
    delay = 0,
    layer = 'fg',
  } = {}) {
    this.spawnTextureEffect({
      texture: 'circle_02',
      x,
      y,
      color,
      sizeStart,
      sizeEnd,
      alpha,
      life,
      delay,
      blend: 'lighter',
      layer,
    });
  }

  spawnShieldShatter(x, y, count = 8) {
    // Brief cyan-white flash ring + core glint
    this.spawnShieldRing(x, y, {
      color: '#A5D8FF',
      sizeStart: 28,
      sizeEnd: 98,
      alpha: 0.88,
      life: 0.24,
      layer: 'fg',
    });
    this.spawnTextureEffect({
      texture: 'flare_01',
      x,
      y,
      color: '#E7F5FF',
      sizeStart: 22,
      sizeEnd: 64,
      rotation: Math.random() * Math.PI,
      alpha: 0.85,
      life: 0.16,
      blend: 'lighter',
      layer: 'fg',
    });

    // 7-9 crisp cyan/white crystal shard particles bursting outward
    const shardColors = ['#74C0FC', '#A5D8FF', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 115 + Math.random() * 135;
      const life = 0.30 + Math.random() * 0.18;
      pushCapped(this.particles, {
        x: x + Math.cos(ang) * 8,
        y: y + Math.sin(ang) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 26,
        color: shardColors[i % shardColors.length],
        size: 3.4 + Math.random() * 2.0,
        kind: i % 3 === 0 ? 'streak' : 'diamond',
        drag: 3.2,
        gravity: 165,
        life,
        maxLife: life,
      }, CAPS.PARTICLES);
    }
  }

  // ==================== GROUND DECALS, DUST PUFFS & REALM AMBIENTS ====================

  spawnFloorDecal({
    x,
    y,
    radius = 54,
    kind = 'scorch',
    color = null,
    life = 3.2,
  }) {
    const defaultColors = {
      scorch: '#F76707',
      solar: '#FF922B',
      burn: '#E8590C',
      frost: '#74C0FC',
      poison: '#20C997',
      crack: '#FFE066',
      crit: '#FFE066',
      snap: '#FFD43B',
    };
    const normKind = (kind === 'solar' || kind === 'burn') ? 'scorch'
      : (kind === 'crit' || kind === 'snap') ? 'crack'
      : kind;
    pushCapped(this.decals, {
      x,
      y,
      radius,
      kind: normKind,
      color: color || defaultColors[kind] || '#FFE066',
      rotation: Math.random() * Math.PI * 2,
      life,
      maxLife: life,
    }, CAPS.DECALS);
  }

  spawnDustPuff(x, y, scale = 1.0) {
    this.spawnTextureEffect({
      texture: 'smoke_04',
      x,
      y,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 10,
      color: '#D8C3A5',
      sizeStart: 18 * scale,
      sizeEnd: 46 * scale,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.4,
      alpha: 0.44,
      life: 0.34,
      blend: 'source-over',
      layer: 'bg',
      scaleX: 1.25,
      scaleY: 0.55,
    });
    for (let i = 0; i < 3; i++) {
      const side = i === 0 ? -1 : i === 1 ? 1 : (Math.random() < 0.5 ? -1 : 1);
      const life = 0.24 + Math.random() * 0.14;
      pushCapped(this.particles, {
        x: x + side * (6 + Math.random() * 8),
        y: y + (Math.random() - 0.5) * 5,
        vx: side * (38 + Math.random() * 44),
        vy: -14 - Math.random() * 20,
        color: '#E6D5BE',
        size: 2.2 * scale,
        kind: 'dot',
        drag: 3.4,
        gravity: 40,
        life,
        maxLife: life,
      }, CAPS.PARTICLES);
    }
  }

  spawnTrailParticle(x, y, color = '#FFE066', size = 2.6, kind = 'dot') {
    const life = 0.18 + Math.random() * 0.10;
    pushCapped(this.particles, {
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 26,
      vy: -12 + (Math.random() - 0.5) * 20,
      color,
      size,
      kind,
      drag: 3.5,
      gravity: kind === 'dot' ? -18 : 0,
      life,
      maxLife: life,
    }, CAPS.PARTICLES);
  }

  _makeAmbientParticle(realm, w, h, randomPos = true) {
    if (realm === 'norse') {
      const isDiamond = Math.random() < 0.35;
      return {
        realm,
        x: Math.random() * (w + 120),
        y: randomPos ? Math.random() * h : -12,
        vx: -28 - Math.random() * 26,
        vy: 34 + Math.random() * 34,
        size: isDiamond ? (2.8 + Math.random() * 2.2) : (1.8 + Math.random() * 2.0),
        phase: Math.random() * Math.PI * 2,
        alpha: isDiamond ? 0.52 : 0.38,
        color: isDiamond ? '#A5D8FF' : '#E7F5FF',
        kind: isDiamond ? 'diamond' : 'snow',
      };
    }
    if (realm === 'egypt') {
      return {
        realm,
        x: randomPos ? Math.random() * w : -10,
        y: Math.random() * h,
        vx: 16 + Math.random() * 24,
        vy: -5 + (Math.random() - 0.5) * 14,
        size: 1.5 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.28 + Math.random() * 0.24,
        color: Math.random() < 0.45 ? '#FFE066' : '#FFC078',
        kind: 'mote',
      };
    }
    if (realm === 'cthulhu') {
      const isBubble = Math.random() < 0.52;
      return {
        realm,
        x: Math.random() * w,
        y: randomPos ? Math.random() * h : h + 14,
        vx: (Math.random() - 0.5) * 12,
        vy: -(16 + Math.random() * 22),
        size: isBubble ? (2.8 + Math.random() * 3.8) : (1.8 + Math.random() * 2.0),
        phase: Math.random() * Math.PI * 2,
        alpha: isBubble ? 0.36 : 0.42,
        color: isBubble ? '#38D9A9' : (Math.random() < 0.5 ? '#DA77F2' : '#20C997'),
        kind: isBubble ? 'bubble' : 'spore',
      };
    }
    // Default: 'greek' — rising golden-orange embers (some drifting from the 4 Olympus fire bowls)
    const fromBrazier = Math.random() < 0.55;
    let bx = Math.random() * w;
    let by = randomPos ? Math.random() * h : h + 8;
    if (fromBrazier) {
      const br = GREEK_BRAZIER_NORM[Math.floor(Math.random() * GREEK_BRAZIER_NORM.length)];
      bx = -30 + br.nx * (w + 60) + (Math.random() - 0.5) * 28;
      by = -20 + br.ny * (h + 40) - (randomPos ? Math.random() * 80 : 0);
    }
    return {
      realm: 'greek',
      x: bx,
      y: by,
      vx: (Math.random() - 0.5) * 14,
      vy: -(22 + Math.random() * 32),
      size: 1.6 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.44 + Math.random() * 0.30,
      color: Math.random() < 0.5 ? '#FFE066' : '#FF922B',
      kind: 'ember',
      life: fromBrazier ? (1.4 + Math.random() * 1.4) : (3.0 + Math.random() * 2.0),
      maxLife: 2.8,
    };
  }

  seedAmbients(realm, w, h) {
    const key = (realm === 'norse' || realm === 'egypt' || realm === 'cthulhu') ? realm : 'greek';
    this.ambientRealm = key;
    this.ambients = [];
    const targetCount = key === 'norse' ? 26 : key === 'cthulhu' ? 22 : 24;
    for (let i = 0; i < Math.min(CAPS.AMBIENTS, targetCount); i++) {
      this.ambients.push(this._makeAmbientParticle(key, w, h, true));
    }
  }

  updateAmbients(realm, w, h, dt) {
    const key = (realm === 'norse' || realm === 'egypt' || realm === 'cthulhu') ? realm : 'greek';
    if (this.ambientRealm !== key || this.ambients.length === 0) {
      this.seedAmbients(key, w, h);
    }
    if (dt <= 0) return;
    this.ambientTime += dt;

    for (let i = 0; i < this.ambients.length; i++) {
      const a = this.ambients[i];
      a.phase += dt * 2.2;
      if (key === 'greek') {
        a.x += (a.vx + Math.sin(a.phase) * 14) * dt;
        a.y += a.vy * dt;
        if (typeof a.life === 'number') a.life -= dt;
        if (a.y < -12 || (typeof a.life === 'number' && a.life <= 0)) {
          this.ambients[i] = this._makeAmbientParticle(key, w, h, false);
        }
      } else if (key === 'norse') {
        a.x += (a.vx + Math.sin(a.phase) * 8) * dt;
        a.y += a.vy * dt;
        if (a.y > h + 14 || a.x < -16) {
          this.ambients[i] = this._makeAmbientParticle(key, w, h, false);
        }
      } else if (key === 'egypt') {
        a.x += a.vx * dt;
        a.y += (a.vy + Math.sin(a.phase * 0.8) * 10) * dt;
        if (a.x > w + 14 || a.y < -14 || a.y > h + 14) {
          this.ambients[i] = this._makeAmbientParticle(key, w, h, false);
        }
      } else {
        a.x += (a.vx + Math.sin(a.phase * 0.9) * 11) * dt;
        a.y += a.vy * dt;
        if (a.y < -16) {
          this.ambients[i] = this._makeAmbientParticle(key, w, h, false);
        }
      }
    }
  }

  renderAmbients(ctx, w = 1160, h = 580) {
    const realm = this.ambientRealm || 'greek';
    const t = this.ambientTime;

    ctx.save();
    if (realm === 'greek') {
      // 4 soft warm flickering radial brazier glows over the Olympus fire bowls!
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < GREEK_BRAZIER_NORM.length; i++) {
        const br = GREEK_BRAZIER_NORM[i];
        const bx = -30 + br.nx * (w + 60);
        const by = -20 + br.ny * (h + 40);
        const flicker = 0.88 + 0.12 * Math.sin(t * 7.2 + i * 1.9) + 0.06 * Math.sin(t * 13.7 + i * 3.1);
        const rad = 74 * flicker;
        const g = ctx.createRadialGradient(bx, by, 4, bx, by, rad);
        g.addColorStop(0, `rgba(255, 224, 102, ${(0.28 * flicker).toFixed(3)})`);
        g.addColorStop(0.42, `rgba(255, 146, 43, ${(0.14 * flicker).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 120, 20, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (realm === 'egypt') {
      // 2 faint diagonal top-left sunbeams across the Duat hall
      ctx.globalCompositeOperation = 'lighter';
      const beams = [
        { x0: w * 0.06, width: 145, skew: 310, alpha: 0.075 },
        { x0: w * 0.28, width: 96, skew: 300, alpha: 0.055 },
      ];
      for (let i = 0; i < beams.length; i++) {
        const bm = beams[i];
        const pulse = 0.85 + 0.15 * Math.sin(t * 0.9 + i * 1.7);
        const g = ctx.createLinearGradient(bm.x0, 0, bm.x0 + bm.skew, h);
        g.addColorStop(0, `rgba(255, 212, 96, ${(bm.alpha * pulse).toFixed(3)})`);
        g.addColorStop(0.65, `rgba(255, 192, 120, ${(bm.alpha * 0.45 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 192, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bm.x0, -10);
        ctx.lineTo(bm.x0 + bm.width, -10);
        ctx.lineTo(bm.x0 + bm.width + bm.skew, h + 10);
        ctx.lineTo(bm.x0 + bm.skew, h + 10);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Ambient motes / embers / snow / bubbles
    for (const a of this.ambients) {
      const tw = 0.65 + 0.35 * Math.sin(a.phase * 1.6);
      if (a.kind === 'bubble') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a.alpha * tw;
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (a.kind === 'diamond') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a.alpha * tw;
        ctx.translate(a.x, a.y);
        ctx.rotate(Math.PI / 4 + Math.sin(a.phase * 0.5) * 0.25);
        ctx.fillStyle = a.color;
        const r = a.size;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      } else {
        ctx.globalCompositeOperation = (a.kind === 'ember' || a.kind === 'mote') ? 'lighter' : 'source-over';
        ctx.globalAlpha = a.alpha * tw;
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ==================== UPDATE & RENDER ====================

  update(dt) {
    if (dt <= 0) return;
    this._updateSpriteList(this.bgSprites, dt);
    this._updateSpriteList(this.fgSprites, dt);

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) this.decals.splice(i, 1);
    }

    for (let i = this.inkSlashes.length - 1; i >= 0; i--) {
      const s = this.inkSlashes[i];
      s.life -= dt;
      if (s.life <= 0) this.inkSlashes.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= damp;
      p.vy = p.vy * damp + (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.flipbooks.length - 1; i >= 0; i--) {
      const fb = this.flipbooks[i];
      fb.age += dt;
      const dur = fb.totalFrames / fb.fps;
      if (fb.age >= dur) {
        if (fb.loop) fb.age %= dur;
        else this.flipbooks.splice(i, 1);
      }
    }
  }

  _updateSpriteList(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const sp = list[i];
      if (sp.delay > 0) {
        sp.delay -= dt;
        continue;
      }
      sp.life -= dt;
      if (sp.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.rotation += sp.rotSpeed * dt;
    }
  }

  renderBackground(ctx) {
    this._renderDecals(ctx);
    this._renderSpriteList(ctx, this.bgSprites);
    this._renderFlipbooks(ctx, 'bg');
  }

  _renderDecals(ctx) {
    for (const d of this.decals) {
      const age = d.maxLife - d.life;
      const fadeIn = clamp(age / 0.08, 0, 1);
      const fadeOut = clamp(d.life / (d.maxLife * 0.35), 0, 1);
      const env = Math.min(fadeIn, fadeOut * fadeOut);
      if (env <= 0.01) continue;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(1, 0.42);
      ctx.rotate(d.rotation);
      const sz = d.radius * 2;

      if (d.kind === 'scorch') {
        const darkTex = getTintedTexture('smoke_04', '#140B0C');
        if (darkTex) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = env * 0.52;
          ctx.drawImage(darkTex, -sz * 0.5, -sz * 0.5, sz, sz);
        }
        const ringTex = getTintedTexture('smoke_04', d.color);
        if (ringTex) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = env * 0.24;
          ctx.drawImage(ringTex, -sz * 0.38, -sz * 0.38, sz * 0.76, sz * 0.76);
        }
      } else if (d.kind === 'frost') {
        const tex = getTintedTexture('magic_05', d.color);
        if (tex) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = env * 0.46;
          ctx.drawImage(tex, -sz * 0.5, -sz * 0.5, sz, sz);
        }
      } else if (d.kind === 'poison') {
        const puddle = getTintedTexture('smoke_04', '#2F9E44');
        const ring = getTintedTexture('circle_02', d.color);
        if (puddle) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = env * 0.44;
          ctx.drawImage(puddle, -sz * 0.5, -sz * 0.5, sz, sz);
        }
        if (ring) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = env * 0.36;
          ctx.drawImage(ring, -sz * 0.46, -sz * 0.46, sz * 0.92, sz * 0.92);
        }
      } else {
        // 'crack' (golden shock-crack for crits / snaps / boss slams)
        const base = getTintedTexture('magic_04', '#140B0C');
        const crack = getTintedTexture('magic_04', d.color);
        if (base) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = env * 0.48;
          ctx.drawImage(base, -sz * 0.54, -sz * 0.54, sz * 1.08, sz * 1.08);
        }
        if (crack) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = env * 0.42;
          ctx.drawImage(crack, -sz * 0.5, -sz * 0.5, sz, sz);
        }
      }
      ctx.restore();
    }
  }

  renderForeground(ctx) {
    this._renderInkSlashes(ctx);
    this._renderSpriteList(ctx, this.fgSprites);
    this._renderParticles(ctx);
    this._renderFlipbooks(ctx, 'fg');
  }

  _renderSpriteList(ctx, list) {
    for (const sp of list) {
      if (sp.delay > 0) continue;
      const tex = getTintedTexture(sp.texture, sp.color);
      const prog = 1 - sp.life / sp.maxLife;
      const eased = easeOutQuad(prog);
      const size = sp.sizeStart + (sp.sizeEnd - sp.sizeStart) * eased;

      const fadeIn = sp.fadeInFrac > 0 ? clamp(prog / sp.fadeInFrac, 0, 1) : 1;
      const fadeOut = clamp((1 - prog) / (1 - sp.fadeInFrac * 0.5), 0, 1);
      const alpha = sp.alpha * Math.min(fadeIn, fadeOut * fadeOut);
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rotation);
      ctx.scale(sp.scaleX || 1, sp.scaleY || 1);
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = sp.blend || 'lighter';

      if (tex) {
        ctx.drawImage(tex, -size * 0.5, -size * 0.5, size, size);
      } else {
        // Fallback crisp radial glow if image is still decoding
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.45);
        g.addColorStop(0, sp.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderInkSlashes(ctx) {
    for (const sl of this.inkSlashes) {
      const prog = clamp(1 - sl.life / sl.maxLife, 0, 1);
      const sweep = easeOutCubic(prog);
      const fade = Math.pow(1 - prog, 1.35);
      if (fade <= 0.02) continue;

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.scale(1, sl.flip);

      if (sl.variant === 'spear') {
        this._drawSpearThrust(ctx, sl, sweep, fade);
      } else if (sl.variant === 'claw') {
        this._drawClawMarks(ctx, sl, sweep, fade);
      } else {
        this._drawCrescentArc(ctx, sl, sweep, fade);
      }

      ctx.restore();
    }
  }

  _drawCrescentArc(ctx, sl, sweep, fade) {
    const isHeavy = sl.variant === 'heavy';
    const r = sl.radius * (0.86 + 0.22 * sweep);
    const arcSpan = isHeavy ? 2.35 : 1.85;
    const headAngle = -arcSpan * 0.55 + arcSpan * Math.min(1, sweep * 1.25);
    const tailAngle = headAngle - arcSpan * (0.45 + 0.55 * (1 - sweep));
    const midThick = (isHeavy ? 18 : 12.5) * sl.scale * (1 - sweep * 0.45);

    const buildCrescentPath = (thickBoost) => {
      const steps = 14;
      const outerR = r + midThick * 0.5 + thickBoost;
      const innerR = Math.max(6, r - midThick * 0.5 - thickBoost);
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = tailAngle + (headAngle - tailAngle) * u;
        const taper = Math.sin(u * Math.PI);
        const rad = r + (outerR - r) * Math.pow(taper, 0.72);
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = steps; i >= 0; i--) {
        const u = i / steps;
        const a = tailAngle + (headAngle - tailAngle) * u;
        const taper = Math.sin(u * Math.PI);
        const rad = r - (r - innerR) * Math.pow(taper, 1.05);
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
    };

    // Layer 1: Bold Dark-Ink Outer Border (Hades comic/chibi readability!)
    ctx.globalAlpha = fade * 0.92;
    ctx.globalCompositeOperation = 'source-over';
    buildCrescentPath(isHeavy ? 4.2 : 3.2);
    ctx.fillStyle = sl.palette.ink || '#140B0C';
    ctx.fill();

    // Layer 2: Saturated Pantheon Energy Sweep
    ctx.globalAlpha = fade * 0.96;
    buildCrescentPath(0);
    const grad = ctx.createLinearGradient(
      Math.cos(tailAngle) * r,
      Math.sin(tailAngle) * r,
      Math.cos(headAngle) * r,
      Math.sin(headAngle) * r
    );
    grad.addColorStop(0, sl.palette.secondary);
    grad.addColorStop(0.6, sl.palette.primary);
    grad.addColorStop(1, sl.palette.core);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle dark-ink trailing rim along the back edge of the crescent cleave
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade * 0.72;
    ctx.strokeStyle = sl.palette.ink || '#140B0C';
    ctx.lineWidth = isHeavy ? 2.4 : 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const rimSteps = 10;
    for (let i = 0; i <= rimSteps; i++) {
      const u = (i / rimSteps) * 0.65;
      const a = tailAngle + (headAngle - tailAngle) * u;
      const rad = Math.max(6, r - midThick * 0.5 * Math.pow(Math.sin(u * Math.PI), 1.05));
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Layer 3: True Razor-Tapered Inner Crescent Core Polygon (additive 'lighter')
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.96;
    const coreSteps = 14;
    const coreStart = tailAngle + (headAngle - tailAngle) * 0.14;
    const coreSpan = headAngle - coreStart;
    const coreHalf = Math.max(1.8, midThick * 0.27);
    const coreR = r + midThick * 0.11;
    ctx.beginPath();
    for (let i = 0; i <= coreSteps; i++) {
      const u = i / coreSteps;
      const a = coreStart + coreSpan * u;
      const t = Math.pow(Math.sin(u * Math.PI), 0.55);
      const rad = coreR + coreHalf * t;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = coreSteps; i >= 0; i--) {
      const u = i / coreSteps;
      const a = coreStart + coreSpan * u;
      const t = Math.pow(Math.sin(u * Math.PI), 0.55);
      const rad = coreR - coreHalf * 0.88 * t;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = sl.palette.core;
    ctx.fill();

    // White-hot leading glint at headAngle
    const gx = Math.cos(headAngle) * (r + midThick * 0.08);
    const gy = Math.sin(headAngle) * (r + midThick * 0.08);
    const glintR = (isHeavy ? 13 : 9.5) * sl.scale * (0.75 + 0.35 * (1 - sweep));
    ctx.globalAlpha = fade * 0.98;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(gx, gy - glintR);
    ctx.lineTo(gx + glintR * 0.24, gy - glintR * 0.24);
    ctx.lineTo(gx + glintR * 1.15, gy);
    ctx.lineTo(gx + glintR * 0.24, gy + glintR * 0.24);
    ctx.lineTo(gx, gy + glintR);
    ctx.lineTo(gx - glintR * 0.24, gy + glintR * 0.24);
    ctx.lineTo(gx - glintR * 1.15, gy);
    ctx.lineTo(gx - glintR * 0.24, gy - glintR * 0.24);
    ctx.closePath();
    ctx.fill();
  }

  _drawClawMarks(ctx, sl, sweep, fade) {
    const offsets = [-13 * sl.scale, 0, 13 * sl.scale];
    const len = sl.radius * 1.45 * (0.65 + 0.45 * sweep);
    const startX = -len * 0.45 + len * 0.18 * sweep;
    const endX = startX + len * 0.85;

    for (let idx = 0; idx < offsets.length; idx++) {
      const yOff = offsets[idx];
      const curve = (idx - 1) * 5.5;
      const w = (idx === 1 ? 6.2 : 4.6) * sl.scale * (1 - sweep * 0.35);

      const drawRib = (width, color, alpha, comp) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.globalCompositeOperation = comp;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, yOff - curve);
        ctx.quadraticCurveTo((startX + endX) * 0.5, yOff + 8, endX, yOff + curve);
        ctx.stroke();
        ctx.restore();
      };

      // 1) Dark ink outer stroke
      drawRib(w + 5.0, sl.palette.ink || '#140B0C', fade * 0.90, 'source-over');
      // 2) Saturated pantheon slash
      drawRib(w + 1.2, idx === 1 ? sl.palette.primary : sl.palette.secondary, fade * 0.95, 'source-over');
      // 3) Blazing additive white core
      drawRib(Math.max(1.5, w * 0.45), sl.palette.core, fade * 0.95, 'lighter');
    }
  }

  _drawSpearThrust(ctx, sl, sweep, fade) {
    const len = sl.radius * 1.85 * (0.55 + 0.55 * sweep);
    const halfW = 10.5 * sl.scale * (1 - sweep * 0.55);
    const x0 = -len * 0.45;
    const x1 = len * 0.65;

    const buildLance = (pad) => {
      ctx.beginPath();
      ctx.moveTo(x1 + pad * 2.2, 0);
      ctx.lineTo(x0 + len * 0.32, -(halfW + pad));
      ctx.lineTo(x0 - pad, 0);
      ctx.lineTo(x0 + len * 0.32, halfW + pad);
      ctx.closePath();
    };

    // Layer 1: Dark-ink border
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade * 0.92;
    buildLance(3.4);
    ctx.fillStyle = sl.palette.ink || '#140B0C';
    ctx.fill();

    // Layer 2: Pantheon energy lance
    ctx.globalAlpha = fade * 0.96;
    buildLance(0);
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, sl.palette.secondary);
    g.addColorStop(0.55, sl.palette.primary);
    g.addColorStop(1, sl.palette.core);
    ctx.fillStyle = g;
    ctx.fill();

    // Layer 3: Additive white piercing core line + shock cone
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.98;
    ctx.strokeStyle = sl.palette.core;
    ctx.lineWidth = Math.max(2, halfW * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + len * 0.18, 0);
    ctx.lineTo(x1 + 6, 0);
    ctx.stroke();

    // Crisp velocity ring around spear tip
    ctx.strokeStyle = sl.palette.primary;
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = fade * 0.72;
    ctx.beginPath();
    ctx.ellipse(x0 + len * 0.46, 0, 5 + sweep * 6, (14 + sweep * 14) * sl.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  _renderParticles(ctx) {
    for (const p of this.particles) {
      const ratio = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = ratio * 0.95;
      ctx.globalCompositeOperation = 'lighter';
      if (p.kind === 'streak') {
        const ang = Math.atan2(p.vy, p.vx);
        const spd = Math.hypot(p.vx, p.vy);
        const len = clamp(spd * 0.045, 5, 22);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, p.size * ratio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(2, 0);
        ctx.stroke();
      } else if (p.kind === 'diamond') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        const r = p.size * (0.45 + 0.55 * ratio);
        ctx.fillStyle = p.color;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * ratio, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderFlipbooks(ctx, layer) {
    for (const fb of this.flipbooks) {
      if (fb.layer !== layer) continue;
      const img = fb.image;
      if (!img || !img.complete || img.naturalWidth === 0) continue;
      const frameIdx = Math.min(fb.totalFrames - 1, Math.floor(fb.age * fb.fps));
      const fw = img.naturalWidth / fb.cols;
      const fh = img.naturalHeight / fb.rows;
      const col = frameIdx % fb.cols;
      const row = Math.floor(frameIdx / fb.cols);
      const dw = fw * fb.scale;
      const dh = fh * fb.scale;

      ctx.save();
      ctx.translate(fb.x, fb.y);
      ctx.rotate(fb.rotation);
      ctx.globalAlpha = fb.alpha;
      ctx.globalCompositeOperation = fb.blend || 'source-over';
      ctx.drawImage(img, col * fw, row * fh, fw, fh, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
  }
}
