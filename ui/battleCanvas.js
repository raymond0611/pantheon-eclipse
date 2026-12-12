// 60fps Canvas2D Real-Time Battle Renderer v0.5.1
// Clean, Sleek, Zero-Clutter VFX:
// - 4 Illustrated Biome Arena Backdrops (Olympus / Asgard Bifrost / Duat Temple / Sunken R'lyeh)
// - Subtle Cinematic Camera Zoom + Slow-Mo (never obscures battlefield!)
// - Density-Capped, Sleek Translucent Elemental Effects (NO giant wireframe ellipses, NO screen-covering SVG web!)

import { getPortraitImage } from '../assets/portraits.js';

const ARENA_BG_PATHS = {
  greek: './assets/bg/arena_greek.jpg',
  norse: './assets/bg/arena_norse.jpg',
  egypt: './assets/bg/arena_egypt.jpg',
  cthulhu: './assets/bg/arena_rlyeh.jpg',
};
const arenaBgCache = new Map();
function getArenaBg(realm) {
  const key = ARENA_BG_PATHS[realm] ? realm : 'greek';
  if (!arenaBgCache.has(key)) {
    const img = new Image();
    img.src = ARENA_BG_PATHS[key];
    arenaBgCache.set(key, img);
  }
  return arenaBgCache.get(key);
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

export class BattleCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reset();
  }

  reset() {
    this.particles = [];
    this.bolts = [];
    this.projectiles = [];
    this.slashes = [];
    this.popups = [];
    this.bursts = [];
    this.screenFlash = 0;
    this.screenFlashColor = '#FFD43B';
    this.hitstop = 0;
    this.shake = 0;
    this.camZoom = 1.0;
    this.targetZoom = 1.0;
    this.camX = this.canvas.width * 0.5;
    this.camY = this.canvas.height * 0.5;
    this.targetCamX = this.canvas.width * 0.5;
    this.targetCamY = this.canvas.height * 0.5;
    this.camHoldTimer = 0;
    this.slowMoTimer = 0;
    this.unitCoords = new Map();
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
    for (const u of [...engine.allies, ...engine.enemies]) {
      this.unitCoords.set(u.uid, this.getPos(u));
    }
  }

  getPos(u) {
    const w = this.canvas.width;
    if (u.side === 'player') {
      const x = 96 + u.c * 102 + (u.r - 2) * 5;
      const y = 68 + u.r * 101;
      return { x, y };
    }
    const x = w - 268 + (u.c - 0.5) * 164 - (u.r - 1) * 8;
    const y = 130 + u.r * 148;
    return { x, y };
  }

  spawnLocalImpact(p, element, isCrit) {
    const col = element === 'war' ? '#FF6B6B'
      : element === 'underworld' ? '#CC5DE8'
      : element === 'frost' ? '#66D9E8'
      : element === 'tempest' ? '#339AF0'
      : element === 'solar' ? '#FF922B'
      : element === 'plague' ? '#51CF66'
      : '#FFD43B';

    if (element === 'war' || element === 'underworld' || element === 'tempest' || isCrit) {
      pushCapped(this.slashes, {
        x: p.x, y: p.y,
        r: isCrit ? 34 : 26,
        angle: -0.8 + (Math.random() - 0.5) * 0.9,
        color: col,
        life: 0.20, maxLife: 0.20,
      }, 4);
    } else if (element === 'frost' || element === 'solar' || element === 'plague') {
      pushCapped(this.bursts, { x: p.x, y: p.y, maxR: 46, color: col, life: 0.26, maxLife: 0.26 }, 4);
    }
  }

  ingestFx(fxList, engine, sfx) {
    for (const fx of fxList) {
      if (fx.type === 'screenShake') {
        this.shake = Math.max(this.shake, Math.min(10, fx.power || 5));
      } else if (fx.type === 'bossWarn') {
        if (sfx) sfx.playBossWarn();
        const bp = this.unitCoords.get(fx.from);
        if (bp) this.triggerCameraFocus(bp.x - 90, bp.y, 1.07, 0.45, 0.0);
        this.screenFlash = 0.22;
        this.screenFlashColor = '#FA5252';
      } else if (fx.type === 'bossWave') {
        const a = this.unitCoords.get(fx.from) || { x: this.canvas.width * 0.78, y: this.canvas.height * 0.5 };
        this.triggerCameraFocus(this.canvas.width * 0.50, this.canvas.height * 0.5, 1.07, 0.38, 0.20);
        pushCapped(this.bursts, { x: a.x, y: a.y, maxR: 190, color: '#20C997', life: 0.42, maxLife: 0.42 }, 4);
        this.screenFlash = 0.28;
        this.screenFlashColor = '#20C997';
      } else if (fx.type === 'zodiacShift') {
        // Subtle sound + soft tint pulse — NO screen-blocking canvas banner or wireframe lines!
        if (sfx) sfx.playZodiac();
        this.screenFlash = 0.12;
        this.screenFlashColor = fx.zodiac?.color || '#FFD43B';
      } else if (fx.type === 'solarDetonate') {
        const p = this.unitCoords.get(fx.targetUid);
        if (p) {
          this.triggerCameraFocus(p.x, p.y, 1.07, 0.30, 0.14);
          pushCapped(this.bursts, { x: p.x, y: p.y, maxR: 120, color: '#FF922B', life: 0.36, maxLife: 0.36 }, 4);
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            const spd = 85 + Math.random() * 120;
            pushCapped(this.particles, { x: p.x, y: p.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4.5, color: i % 2 ? '#FFD43B' : '#FF6B6B', shape: 'circle', life: 0.42, maxLife: 0.42 }, 42);
          }
        }
      } else if (fx.type === 'unitDeath') {
        const p = this.unitCoords.get(fx.uid);
        if (p) {
          pushCapped(this.bursts, { x: p.x, y: p.y, maxR: 72, color: fx.side === 'player' ? '#FF8787' : '#FFD43B', life: 0.32, maxLife: 0.32 }, 4);
          for (let i = 0; i < 12; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 50 + Math.random() * 130;
            pushCapped(this.particles, { x: p.x, y: p.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4, color: fx.side === 'player' ? '#FF8787' : '#38D9A9', shape: 'diamond', life: 0.46, maxLife: 0.46 }, 42);
          }
        }
      } else if (fx.type === 'lightningArc') {
        const a = this.unitCoords.get(fx.from);
        const b = this.unitCoords.get(fx.to);
        if (a && b) {
          pushCapped(this.bolts, { x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: '#FFD43B', life: 0.18, maxLife: 0.18 }, 4);
        }
      } else if (fx.type === 'attackArc') {
        const a = this.unitCoords.get(fx.from);
        const b = this.unitCoords.get(fx.to);
        if (a && b) {
          const el = fx.element || 'physical';
          if (el === 'thunder') {
            pushCapped(this.bolts, { x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: '#FFD43B', life: 0.18, maxLife: 0.18 }, 4);
          } else {
            const col = el === 'solar' ? '#FF922B'
              : el === 'plague' ? '#51CF66'
              : el === 'eldritch' ? '#20C997'
              : el === 'underworld' ? '#CC5DE8'
              : el === 'frost' ? '#66D9E8'
              : el === 'tempest' ? '#339AF0'
              : el === 'war' ? '#FF6B6B' : '#FFD43B';
            pushCapped(this.projectiles, {
              x1: a.x, y1: a.y, x2: b.x, y2: b.y,
              arcH: -18 - Math.random() * 14,
              color: col,
              size: el === 'solar' ? 6.5 : 5,
              life: 0.18, maxLife: 0.18,
            }, 6);
          }
        }
      } else if (fx.type === 'damageText') {
        const p = this.unitCoords.get(fx.targetUid);
        if (p) {
          if (fx.isExecute) this.triggerCameraFocus(p.x, p.y, 1.07, 0.30, 0.16);
          if (!fx.isDot && fx.amount > 0) this.spawnLocalImpact(p, fx.element || 'war', fx.isCrit);
          const text = fx.isDodge ? '閃避!'
            : fx.isExecute ? (fx.amount > 0 ? `處決 ${fx.amount}!` : '處決!')
            : (fx.isCrit ? `${fx.amount}!` : `${fx.amount}`);
          const color = fx.isDodge ? '#66D9E8'
            : fx.isExecute ? '#CC5DE8'
            : fx.isDot ? (fx.element === 'solar' ? '#FFA94D' : '#69DB7C')
            : fx.isCrit ? '#FFD43B'
            : fx.element === 'eldritch' ? '#38D9A9' : '#FFFFFF';
          pushCapped(this.popups, {
            x: p.x + (Math.random() - 0.5) * 30,
            y: Math.max(28, p.y - 34),
            vy: fx.isCrit ? -66 : (fx.isDot ? -26 : -44),
            text,
            isCrit: fx.isCrit || fx.isExecute,
            isDot: !!fx.isDot,
            color,
            life: fx.isDot ? 0.50 : 0.78,
            maxLife: fx.isDot ? 0.50 : 0.78,
          }, 28);
          if (sfx && !fx.isDot && fx.amount > 0) sfx.playHit(fx.combo || 1, fx.isCrit);
          if (!fx.isDot) {
            for (let i = 0; i < (fx.isCrit ? 5 : 2); i++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 55 + Math.random() * 115;
              pushCapped(this.particles, {
                x: p.x, y: p.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
                r: fx.isCrit ? 3.8 : 2.8, color: fx.isCrit ? '#FFD43B' : '#FFF3BF', shape: 'circle',
                life: 0.30, maxLife: 0.30,
              }, 42);
            }
          }
        }
      } else if (fx.type === 'snapBurst') {
        if (sfx) sfx.playSnap();
        this.hitstop = 0.06;
        this.triggerCameraFocus(this.canvas.width * 0.54, this.canvas.height * 0.5, 1.09, 0.42, 0.22);
        const col = fx.style === 'solar' ? '#FF922B' : fx.style === 'order' ? '#74C0FC' : fx.style === 'eldritch' ? '#20C997' : '#FFD43B';
        this.screenFlash = 0.30;
        this.screenFlashColor = col;
        for (const e of engine.enemies.filter(x => x.alive)) {
          const ep = this.unitCoords.get(e.uid);
          if (ep) {
            pushCapped(this.bursts, { x: ep.x, y: ep.y, maxR: 88, color: col, life: 0.36, maxLife: 0.36 }, 4);
            pushCapped(this.bolts, { x1: ep.x, y1: 0, x2: ep.x, y2: ep.y, color: col, life: 0.26, maxLife: 0.26 }, 4);
          }
        }
        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * Math.PI * 2;
          pushCapped(this.particles, {
            x: this.canvas.width * 0.5, y: this.canvas.height * 0.5,
            vx: Math.cos(ang) * (150 + Math.random() * 180),
            vy: Math.sin(ang) * (150 + Math.random() * 180),
            r: 4.5, color: i % 2 === 0 ? col : '#FFFFFF', shape: 'diamond',
            life: 0.45, maxLife: 0.45,
          }, 42);
        }
      }
    }
  }

  render(engine, rawDt) {
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - rawDt);
    }

    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    const dt = this.hitstop > 0 ? 0 : rawDt * this.getTimeScale();

    if (this.camHoldTimer > 0) {
      this.camHoldTimer = Math.max(0, this.camHoldTimer - rawDt);
    } else {
      this.targetZoom = 1.0;
      this.targetCamX = this.canvas.width * 0.5;
      this.targetCamY = this.canvas.height * 0.5;
    }
    const lerp = Math.min(1, rawDt * 7.5);
    this.camZoom += (this.targetZoom - this.camZoom) * lerp;
    this.camX += (this.targetCamX - this.camX) * lerp;
    this.camY += (this.targetCamY - this.camY) * lerp;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    this.shake = Math.max(0, this.shake - rawDt * 32);
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -this.camY);

    // 1. Illustrated Biome Arena Backdrop
    const bgImg = getArenaBg(engine.waveDef.realm || (engine.waveDef.isBoss ? 'cthulhu' : 'greek'));
    if (bgImg.complete && bgImg.naturalWidth > 0) {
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

    // Center Clash Line
    ctx.strokeStyle = engine.waveDef.isBoss ? 'rgba(56, 217, 169, 0.24)' : 'rgba(255, 212, 59, 0.20)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(w * 0.53, 24); ctx.lineTo(w * 0.53, h - 24); ctx.stroke();
    ctx.setLineDash([]);

    // Soft Radial Energy Bursts (replaces harsh giant wireframe ovals!)
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) { this.bursts.splice(i, 1); continue; }
      const prog = 1 - b.life / b.maxLife;
      const rad = 14 + (b.maxR - 14) * prog;
      const g = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.65, b.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.globalAlpha = (1 - prog) * 0.45;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 2. Render Units (Y-depth sorted)
    const drawList = [...engine.allies, ...engine.enemies]
      .filter(u => u.alive)
      .sort((a, b) => this.getPos(a).y - this.getPos(b).y);

    for (const u of drawList) {
      const base = this.getPos(u);
      const lungeDir = u.side === 'player' ? 1 : -1;
      const x = base.x + lungeDir * u.lunge * 24;
      const y = base.y - Math.sin(u.lunge * Math.PI) * 12;
      this.unitCoords.set(u.uid, { x, y });

      const size = u.isBossUnit ? 120 : 68;
      const breath = Math.sin(engine.time * 4.5 + u.r * 2 + u.c) * 0.032;
      const scaleX = 1 + breath - u.lunge * 0.07;
      const scaleY = 1 - breath + u.lunge * 0.10;

      // Ground Shadow
      ctx.save();
      ctx.fillStyle = 'rgba(10, 4, 6, 0.55)';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y + size * 0.50, size * 0.46, size * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const key = u.side === 'player' ? u.def.id : u.sprite;
      const img = getPortraitImage(key);

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scaleX, scaleY);

      ctx.save();
      roundRect(ctx, -size / 2, -size / 2, size, size, 12);
      ctx.clip();
      ctx.fillStyle = '#2D1B1A';
      ctx.fillRect(-size / 2, -size / 2, size, size);
      if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, -size / 2, -size / 2, size, size);
      if (u.hitFlash > 0.2) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, u.hitFlash * 0.6)})`;
        ctx.fillRect(-size / 2, -size / 2, size, size);
      }
      if (u.slowTimer > 0) {
        ctx.fillStyle = 'rgba(102, 217, 232, 0.26)';
        ctx.fillRect(-size / 2, -size / 2, size, size);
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
      ctx.restore();

      if (u.isBossUnit && u.ability?.type === 'DreamCollapse' && engine.bossTelegraphTimer > 0) {
        const tw = 160, th = 15;
        const tx = x - tw / 2, ty = y - size / 2 - 25;
        const prog = 1 - (engine.bossTelegraphTimer / engine.bossTelegraphMax);
        ctx.fillStyle = '#140B0C';
        roundRect(ctx, tx - 2, ty - 2, tw + 4, th + 4, 5); ctx.fill();
        ctx.fillStyle = '#E03131';
        roundRect(ctx, tx, ty, tw * Math.max(0.05, prog), th, 3); ctx.fill();
        ctx.font = '900 10px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFF5EA';
        ctx.fillText(`夢境坍縮 ${engine.bossTelegraphTimer.toFixed(1)}s [SPACE斷招!]`, x, ty + th / 2);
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
      if (u.burnStacks > 0) badges.push({ txt: `灼${u.burnStacks}`, bg: '#E8590C' });
      if (u.poisonStacks > 0) badges.push({ txt: `毒${u.poisonStacks}`, bg: '#2F9E44' });
      if (u.slowTimer > 0) badges.push({ txt: '霜', bg: '#15AABF' });
      if (u.vulnerable > 1.05) badges.push({ txt: '易傷', bg: '#C92A2A' });
      if (badges.length > 0) {
        let bxOff = x - size / 2 + 2;
        const byTop = y - size / 2 + 3;
        ctx.font = '900 9px "Noto Sans TC", sans-serif';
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

      const bw = u.isBossUnit ? 160 : 88;
      const bh = u.isBossUnit ? 17 : 14;
      const bx = x - bw / 2;
      const by = y + size * 0.5 + 3;

      ctx.fillStyle = '#140B0C';
      roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, 5); ctx.fill();
      ctx.fillStyle = '#2B1A1B';
      roundRect(ctx, bx, by, bw, bh, 3); ctx.fill();

      const hpPct = Math.max(0, Math.min(1, u.hp / u.maxHp));
      ctx.fillStyle = u.side === 'player' ? '#2F9E44' : '#E03131';
      if (hpPct > 0) { roundRect(ctx, bx, by, Math.max(4, bw * hpPct), bh, 3); ctx.fill(); }
      if (u.shield > 0) {
        ctx.fillStyle = '#74C0FC';
        ctx.fillRect(bx, by, bw * Math.min(1, u.shield / u.maxHp), 3.5);
      }

      const fmtHp = (v) => v >= 10000 ? `${(v / 1000).toFixed(1)}k` : `${Math.ceil(v)}`;
      const hpStr = u.shield > 0 ? `${fmtHp(u.hp)}/${fmtHp(u.maxHp)} +${Math.ceil(u.shield)}` : `${fmtHp(u.hp)}/${fmtHp(u.maxHp)}`;
      ctx.font = u.isBossUnit ? '900 11px "Noto Sans TC", sans-serif' : '900 9.5px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#140B0C'; ctx.lineWidth = 3;
      ctx.strokeText(hpStr, x, by + bh * 0.5 + 0.5);
      ctx.fillStyle = u.shield > 0 ? '#E7F5FF' : '#FFFFFF';
      ctx.fillText(hpStr, x, by + bh * 0.5 + 0.5);

      ctx.textBaseline = 'alphabetic';
      ctx.font = '900 11px "Noto Sans TC", sans-serif';
      ctx.strokeStyle = '#140B0C'; ctx.lineWidth = 3.5;
      const starTxt = (u.side === 'player' && u.star > 1) ? ` ${'★'.repeat(u.star)}` : '';
      const label = u.side === 'player' ? `${u.def.name}${starTxt}` : u.name;
      ctx.strokeText(label, x, by + bh + 12);
      ctx.fillStyle = u.side === 'player' ? '#FFF3BF' : '#FFC9C9';
      ctx.fillText(label, x, by + bh + 12);
    }

    // 3. Sleek Energy Orbs (compact & translucent — zero clutter!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) { this.projectiles.splice(i, 1); continue; }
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
      const tail = evalPt(Math.max(0, t - 0.16));
      ctx.save();
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.size * 0.65;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); ctx.stroke();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(head.x, head.y, pr.size * 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(head.x, head.y, pr.size * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 4. Compact Tapered Slash Crescents (max 4 on screen!)
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      if (sl.life <= 0) { this.slashes.splice(i, 1); continue; }
      const prog = 1 - sl.life / sl.maxLife;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle + prog * 1.1);
      ctx.globalAlpha = (1 - prog) * 0.72;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 4.2 * (1 - prog) + 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, sl.r, -0.7, 0.7);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Razor-Thin Glowing Lightning Bolts (max 4!)
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) { this.bolts.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = (b.life / b.maxLife) * 0.82;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      for (let s = 1; s < 5; s++) {
        const t = s / 5;
        ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + (Math.random() - 0.5) * 18, b.y1 + (b.y2 - b.y1) * t + (Math.random() - 0.5) * 18);
      }
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.save();
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      if (p.shape === 'diamond') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 7. Floating Damage Numbers
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) { this.popups.splice(i, 1); continue; }
      pop.y += pop.vy * dt;
      if (pop.isCrit) pop.vy += 85 * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, pop.life / pop.maxLife * 1.45);
      ctx.font = pop.isCrit ? '900 20px "Noto Sans TC", sans-serif'
        : pop.isDot ? '800 11.5px "Noto Sans TC", sans-serif'
        : '800 14.5px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#140B0C';
      ctx.lineWidth = pop.isDot ? 2.8 : 4;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();

    if (engine.corruption >= 70) {
      const pulse = 0.24 + Math.sin(engine.time * 5) * 0.08;
      ctx.strokeStyle = `rgba(32, 201, 151, ${pulse})`;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, w - 14, h - 14);
    }

    if (this.screenFlash > 0) {
      this.screenFlash = Math.max(0, this.screenFlash - rawDt * 1.4);
      ctx.save();
      ctx.globalAlpha = this.screenFlash * 0.35;
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}
