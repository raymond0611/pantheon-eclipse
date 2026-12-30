// Pure Headless Spatial Synergy & Real-Time Autobattler Engine
// Runs identically in Browser (60fps visual loop) and Node.js CLI (Monte Carlo balance simulator)

import { isCellUnlockedAtLevel } from './shopPool.js';
import { isEn, pick, locUnitName, locUnitConduitBody, locEnemyName, locZodiac, locReinforceBanner } from './i18n.js';

export const GRID_SIZE = 5;
export const MAX_CHAIN_DEPTH = 12;

export const DIR_ORDER = ['up', 'right', 'down', 'left'];
export const DIR_OFFSETS = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

export function rotateDir(dir, steps = 0) {
  const idx = DIR_ORDER.indexOf(dir);
  if (idx === -1) return dir;
  return DIR_ORDER[(idx + ((steps % 4) + 4) % 4) % 4];
}

export function getRotatedDirs(dirs = [], rot = 0) {
  return dirs.map(d => rotateDir(d, rot));
}

const DIR_SHORT_ZH = { up: '上', right: '右', down: '下', left: '左' };
const DIR_SIDE_ZH = { up: '上方', right: '右方', down: '下方', left: '左方' };
const DIR_SIDE_EN = { up: 'Up', right: 'Right', down: 'Down', left: 'Left' };

export function formatConduitTargetPhrase(dirs = [], lang = null) {
  const useEn = lang ? lang === 'en' : isEn();
  const ordered = DIR_ORDER.filter(d => dirs.includes(d));
  if (useEn) {
    if (ordered.length === 0) return 'Adjacent units';
    if (ordered.length === 4) return 'All 4 adjacent units';
    if (ordered.length === 1) return `${DIR_SIDE_EN[ordered[0]]} unit`;
    if (ordered.length === 2) return `${DIR_SIDE_EN[ordered[0]]} & ${DIR_SIDE_EN[ordered[1]]} units`;
    return `${ordered.map(d => DIR_SIDE_EN[d]).join(', ')} units`;
  }
  if (ordered.length === 0) return '相鄰單位';
  if (ordered.length === 4) return '四周相鄰單位';
  if (ordered.length === 1) return `${DIR_SIDE_ZH[ordered[0]]}單位`;
  if (ordered.length === 2) {
    if (ordered.includes('up') && ordered.includes('down')) return '上下相鄰單位';
    if (ordered.includes('left') && ordered.includes('right')) return '左右相鄰單位';
    return `${DIR_SIDE_ZH[ordered[0]]}與${DIR_SIDE_ZH[ordered[1]]}單位`;
  }
  return `${ordered.map(d => DIR_SHORT_ZH[d]).join('、')}方單位`;
}

export function formatConduitDesc(def, rot = 0, lang = null) {
  if (!def || !def.conduitDesc) return '';
  const useEn = lang ? lang === 'en' : isEn();
  const activeDirs = getRotatedDirs(def.conduitDirs || [], rot);
  const phrase = formatConduitTargetPhrase(activeDirs, useEn ? 'en' : 'zh-TW');
  if (useEn) {
    const enMeta = locUnitConduitBody(def);
    if (enMeta?.conduitBody) {
      const prefix = enMeta.conduitPrefix || '';
      const singular = activeDirs.length === 1;
      const body = singular
        ? enMeta.conduitBody.replace(/^gain /, 'gains ').replace(/^apply /, 'applies ').replace(/^inflict /, 'inflicts ').replace(/^deal /, 'deals ')
        : enMeta.conduitBody;
      return `${prefix}${phrase}: ${body}`;
    }
  }
  return def.conduitDesc.replace(
    /^(【[^】]+】)?(?:四周相鄰單位|上下相鄰單位|左右相鄰單位|[上下左右]方單位|指向相鄰單位|指向單位)/,
    (_, prefix = '') => `${prefix}${phrase}`
  );
}

export function isCellLocked(r, c, altarLevel = 5) {
  return !isCellUnlockedAtLevel(r, c, altarLevel);
}

function remixFormationPos(list = []) {
  // First mirror rows symmetrically across 0..2: r -> 2 - r
  const mirrored = list.map(e => [2 - e.pos[0], e.pos[1]]);
  const origSig = list.map(e => `${e.pos[0]},${e.pos[1]}`).sort().join('|');
  const mirSig = mirrored.map(p => `${p[0]},${p[1]}`).sort().join('|');
  if (mirSig !== origSig) return mirrored;
  // Already vertically symmetric (e.g. W2 front pair or W4): shift non-Cthulhu units down 1 row (mod 3)
  const used = new Set();
  return list.map(e => {
    let nr = (e.isBossUnit && e.sprite === 'cthulhu') ? e.pos[0] : (e.pos[0] + 1) % 3;
    const nc = e.pos[1];
    while (used.has(`${nr},${nc}`)) nr = (nr + 1) % 3;
    used.add(`${nr},${nc}`);
    return [nr, nc];
  });
}

/**
 * Pure helper for Eclipse +1 post-clear scaling.
 * - When `eclipseLevel <= 0`, returns a deep-cloned `waveDef` untouched (Run 1 is 100% identical).
 * - When `eclipseLevel >= 1`, scales enemy & reinforcement HP ×1.25 and ATK ×1.18 (rounded),
 *   remixes enemy formation coordinates cleanly without overlaps, and tightens Cthulhu's
 *   DreamCollapse interval from 6.5s → 5.6s.
 * Callers should invoke this ONCE and pass the returned waveDef into `BattleEngine`.
 */
export function applyEclipseWaveModifier(waveDef, eclipseLevel = 0) {
  const cloned = JSON.parse(JSON.stringify(waveDef));
  if (!eclipseLevel || eclipseLevel <= 0) return cloned;

  const hpMult = 1.25;
  const atkMult = 1.18;

  const scaleEnemyList = (list = []) => {
    const remixedPos = remixFormationPos(list);
    return list.map((e, idx) => {
      const next = {
        ...e,
        hp: Math.round(e.hp * hpMult),
        atk: Math.round(e.atk * atkMult),
        pos: remixedPos[idx],
      };
      if (next.ability?.type === 'DreamCollapse') {
        next.ability = { ...next.ability, interval: 5.6 };
      }
      return next;
    });
  };

  cloned.eclipseLevel = eclipseLevel;
  cloned.enemies = scaleEnemyList(cloned.enemies);
  if (Array.isArray(cloned.reinforcements)) {
    cloned.reinforcements = cloned.reinforcements.map(r => ({
      ...r,
      enemies: scaleEnemyList(r.enemies),
    }));
  }
  return cloned;
}

function getTierVal(domainDef, tier) {
  if (!domainDef || tier <= 0) return 0;
  const arr = domainDef.tierValues || [];
  return arr[Math.min(arr.length - 1, tier - 1)] || 0;
}

/**
 * Computes active 18-domain synergies, rotated directional spatial conduit links,
 * altar special terrain tiles, Mythic Fate Combos, global relics, unit engravings,
 * and full stat breakdowns for Inspector & Combat.
 */
export function computeBoardState(grid, {
  unitsById,
  domainsDef,
  fatesDef,
  corruption = 0,
  globalRelics = [],
  altarTiles = {},
}) {
  const domainsById = Object.fromEntries(domainsDef.map(d => [d.id, d]));
  const placed = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = grid[r]?.[c];
      if (!slot) continue;
      const def = unitsById[slot.unitId];
      if (!def) continue;
      const extraDomains = (slot.engravings || []).map(e => e.extraDomain).filter(Boolean);
      const mergedDomains = Array.from(new Set([...def.domains, ...extraDomains]));
      const rotatedDirs = getRotatedDirs(def.conduitDirs || [], slot.rot || 0);
      const tileType = altarTiles[`${r},${c}`] || null;
      placed.push({
        r, c, slot, tileType,
        def: { ...def, domains: mergedDomains, activeConduitDirs: rotatedDirs },
      });
    }
  }

  // 1. Count unique unit IDs per Domain
  const domainSets = {};
  for (const p of placed) {
    for (const d of p.def.domains) {
      if (!domainSets[d]) domainSets[d] = new Set();
      domainSets[d].add(p.def.id);
    }
  }

  const activeDomains = domainsDef
    .map(d => {
      const count = domainSets[d.id]?.size || 0;
      let tier = 0;
      for (const bp of d.tiers) {
        if (count >= bp) tier++;
      }
      return { ...d, count, tier, value: getTierVal(d, tier) };
    })
    .filter(d => d.count > 0)
    .sort((a, b) => b.tier - a.tier || b.count - a.count);

  const domainTierMap = Object.fromEntries(activeDomains.map(d => [d.id, d.tier]));
  const domainValMap = Object.fromEntries(activeDomains.map(d => [d.id, d.value]));

  // 2. Evaluate Spatial Conduit Links (with Rotation + Forge + Nexus + Multi-Link Resonance!)
  const links = [];
  const incomingMods = new Map();
  const incomingSources = new Map();
  const incomingLinkSenders = new Map();
  const getMod = (key) => {
    if (!incomingMods.has(key)) {
      incomingMods.set(key, {
        atkPct: 0, atkSpeedPct: 0, shield: 0, bonusChain: 0,
        bonusBurn: 0, bonusPoison: 0, executeBonusPct: 0, lifesteal: 0,
        flatHp: 0, critChance: 0, frostSlow: 0, corruptionScale: 0,
        zodiacHaste: 0, onCritTeamShield: 0, onCritBurn: 0, onKillAtk: 0, onKillResetCd: 0,
      });
    }
    return incomingMods.get(key);
  };

  const forgeMult = 1 + (domainValMap.forge || 0);
  let totalZodiacHaste = 0;

  for (const p of placed) {
    const dirs = p.def.activeConduitDirs || [];
    const nexusMult = p.tileType === 'nexus' ? 1.5 : 1.0;
    for (const dir of dirs) {
      const [dr, dc] = DIR_OFFSETS[dir];
      const nr = p.r + dr;
      const nc = p.c + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      if (nr === p.r && nc === p.c) continue;
      const targetSlot = grid[nr]?.[nc];
      if (!targetSlot) continue;

      const mult = (p.def.isRelicTile ? forgeMult : 1) * (1 + (p.slot.star - 1) * 0.30) * nexusMult;
      const b = p.def.conduitBonus || {};
      const tKey = `${nr},${nc}`;
      const m = getMod(tKey);
      for (const [k, v] of Object.entries(b)) {
        m[k] = (m[k] || 0) + v * mult;
      }

      const sKey = `${p.r},${p.c}`;
      if (!incomingLinkSenders.has(tKey)) incomingLinkSenders.set(tKey, new Set());
      incomingLinkSenders.get(tKey).add(sKey);

      const flowArrow = ({ up: '↑', down: '↓', left: '←', right: '→' })[dir] || '✦';
      const senderSide = ({ up: '↓', down: '↑', left: '→', right: '←' })[dir] || '✦';
      if (!incomingSources.has(tKey)) incomingSources.set(tKey, []);
      incomingSources.get(tKey).push({
        fromName: locUnitName(p.def),
        desc: formatConduitDesc(p.def, p.slot.rot || 0),
        isRelic: !!p.def.isRelicTile,
        fromDir: dir,
        arrow: flowArrow,
        senderSide,
      });

      links.push({
        from: [p.r, p.c],
        to: [nr, nc],
        color: p.def.isRelicTile ? '#38D9A9' : '#FFD43B',
        sourceName: locUnitName(p.def),
      });
    }
  }

  // Apply Multi-Link Conduit Resonance scaling (2 links -> 1.15x, 3+ links -> 1.30x)
  const incomingLinkCounts = new Map();
  const resonanceMults = new Map();
  let maxIncomingLinks = 0;
  let hubUnitCount = 0;
  for (const [tKey, m] of incomingMods.entries()) {
    const count = incomingLinkSenders.get(tKey)?.size || 0;
    const resMult = count >= 3 ? 1.30 : count === 2 ? 1.15 : 1.0;
    incomingLinkCounts.set(tKey, count);
    resonanceMults.set(tKey, resMult);
    if (count > maxIncomingLinks) maxIncomingLinks = count;
    if (count >= 2) hubUnitCount++;
    if (resMult > 1.0) {
      for (const k of Object.keys(m)) {
        m[k] = m[k] * resMult;
      }
    }
    if (m.zodiacHaste) totalZodiacHaste += m.zodiacHaste;
  }

  // 3. Evaluate Mythic Fate Combos (Strictly Typed statMods!)
  const posById = {};
  for (const p of placed) {
    if (!posById[p.def.id]) posById[p.def.id] = [];
    posById[p.def.id].push([p.r, p.c]);
  }

  const activeFates = [];
  let initialSnapEnergy = 0;
  for (const fate of fatesDef) {
    const hasAll = fate.require.every(id => posById[id]?.length > 0);
    if (!hasAll) continue;
    if (fate.requireAdjacent && fate.require.length === 2) {
      const aList = posById[fate.require[0]];
      const bList = posById[fate.require[1]];
      let adj = false;
      for (const [ar, ac] of aList) {
        for (const [br, bc] of bList) {
          if (Math.abs(ar - br) + Math.abs(ac - bc) === 1) adj = true;
        }
      }
      if (!adj) continue;
    }
    activeFates.push(fate);
    for (const sm of (fate.statMods || [])) {
      if (sm.stat === 'initialSnapEnergy') initialSnapEnergy += sm.value;
    }
  }

  // Abyss terrain adds +12% starting battle corruption per occupied abyss tile
  const abyssTileBonusCorr = placed.filter(p => p.tileType === 'abyss').length * 12;
  const effectiveStartCorr = Math.min(100, Math.max(0, corruption + abyssTileBonusCorr));

  // 4. Compute Effective Combat Stats per Placed Unit
  const corrRatio = effectiveStartCorr / 100;
  const isClarity = effectiveStartCorr <= 30;
  const isResonance = effectiveStartCorr > 30 && effectiveStartCorr < 70;
  const isMadness = effectiveStartCorr >= 70;
  const eldritchAtkVal = domainTierMap.eldritch >= 1 ? (domainValMap.eldritch || 0) * corrRatio : 0;
  const eldritchCritVal = domainTierMap.eldritch >= 1 ? [0, 0.12, 0.24, 0.38][domainTierMap.eldritch] : 0;

  const computedUnits = placed.map(p => {
    const tKey = `${p.r},${p.c}`;
    const starScale = p.slot.star === 3 ? 2.15 : p.slot.star === 2 ? 1.55 : 1.0;
    const mods = incomingMods.get(tKey) || {};
    const sources = incomingSources.get(tKey) || [];
    const incomingLinkCount = incomingLinkCounts.get(tKey) || 0;
    const resonanceMult = resonanceMults.get(tKey) || 1.0;

    let atkPct = (mods.atkPct || 0) + eldritchAtkVal + (mods.corruptionScale || 0) * corrRatio;
    let atkSpeedPct = (mods.atkSpeedPct || 0);
    let hpPct = 0;
    let shield = (mods.shield || 0);
    let critChance = 0.10 + (mods.critChance || 0) + eldritchCritVal;
    let critMult = p.def.ability?.type === 'SnipeLowest' ? (p.def.ability.critMult || 2.0) : 1.65;
    let lifesteal = (mods.lifesteal || 0) + (p.def.ability?.type === 'LifestealStrike' ? (p.def.ability.ratio || 0.22) : 0);
    let executeThreshold = p.def.ability?.type === 'ExecuteLowHP' ? p.def.ability.threshold : 0;
    let bonusChain = Math.round(mods.bonusChain || 0);
    let bonusBurn = Math.round(mods.bonusBurn || 0);
    let bonusPoison = Math.round(mods.bonusPoison || 0);
    let flatHpBonus = mods.flatHp || 0;
    let frostSlow = mods.frostSlow || 0;
    let executeBonusPct = mods.executeBonusPct || 0;
    let pierceBonus = 0;
    let thunderCritDmgAdd = 0;
    let taunt = false;

    // Terrain Tile Bonuses
    if (p.tileType === 'abyss') atkSpeedPct += 0.35;
    if (p.tileType === 'bastion') { shield += 140; taunt = true; }

    // Corruption State Modifiers (Clarity vs Resonance vs Madness)
    if (isClarity) critChance += 0.10;
    if (isResonance) atkPct += 0.12;
    if (isMadness) { atkPct += 0.26; atkSpeedPct += 0.32; }

    // Domain Synergies (100% Data-Driven from domains.json tierValues!)
    if (domainTierMap.thunder >= 1 && p.def.domains.includes('thunder')) {
      atkSpeedPct += domainValMap.thunder;
    }
    if (domainTierMap.behemoth >= 1 && p.def.domains.includes('behemoth')) {
      hpPct += domainValMap.behemoth;
    }
    if (domainTierMap.lunar >= 1 && p.def.domains.includes('lunar')) {
      critChance += domainValMap.lunar;
    }
    if (domainTierMap.charm >= 1) {
      lifesteal += domainValMap.charm;
    }
    if (domainTierMap.underworld >= 1) {
      executeThreshold = Math.max(executeThreshold, domainValMap.underworld);
    }

    // Fate Combo Typed StatMods
    for (const f of activeFates) {
      for (const sm of (f.statMods || [])) {
        if (sm.stat === 'thunderAtkSpeedPct' && p.def.domains.includes('thunder')) atkSpeedPct += sm.value;
        else if (sm.stat === 'thunderCritDmgAdd' && p.def.domains.includes('thunder')) thunderCritDmgAdd += sm.value;
        else if (sm.stat === 'targetAtkPct' && f.targetUnitId === p.def.id) atkPct += sm.value;
        else if (sm.stat === 'targetHpPct' && f.targetUnitId === p.def.id) hpPct += sm.value;
        else if (sm.stat === 'targetPierceBonus' && f.targetUnitId === p.def.id) pierceBonus += sm.value;
        else if (sm.stat === 'underworldExecuteAdd' && p.def.domains.includes('underworld')) executeThreshold += sm.value;
        else if (sm.stat === 'teamLifesteal') lifesteal += sm.value;
        else if (sm.stat === 'teamShield') shield += sm.value;
        else if (sm.stat === 'teamAtkPct') atkPct += sm.value;
        else if (sm.stat === 'teamHpPct') hpPct += sm.value;
        else if (sm.stat === 'teamAtkSpeedPct') atkSpeedPct += sm.value;
        else if (sm.stat === 'teamBonusBurn') bonusBurn += sm.value;
        else if (sm.stat === 'teamFrostSlow') frostSlow = Math.max(frostSlow, sm.value);
        else if (sm.stat === 'teamCritChance') critChance += sm.value;
        else if (sm.stat === 'teamCritDmgAdd') critMult += sm.value;
      }
    }

    // Unit Engravings / Artifacts (amplified by Forge Domain!)
    for (const eng of (p.slot.engravings || [])) {
      for (const sm of (eng.statMods || [])) {
        const val = sm.stat === 'bonusChain' ? Math.round(sm.value) : sm.value * forgeMult;
        if (sm.stat === 'atkPct') atkPct += val;
        else if (sm.stat === 'atkSpeedPct') atkSpeedPct += val;
        else if (sm.stat === 'lifesteal') lifesteal += val;
        else if (sm.stat === 'bonusChain') bonusChain += val;
        else if (sm.stat === 'bonusBurn') bonusBurn += Math.round(val);
        else if (sm.stat === 'flatHp') flatHpBonus += Math.round(val);
        else if (sm.stat === 'frostSlow') frostSlow = Math.max(frostSlow, val);
      }
    }

    // Global Relics (Typed statMods!)
    for (const rel of globalRelics) {
      for (const sm of (rel.statMods || [])) {
        if (sm.stat === 'teamShield') shield += sm.value;
        else if (sm.stat === 'teamAtkPct') atkPct += sm.value;
        else if (sm.stat === 'teamAtkSpeedPct') atkSpeedPct += sm.value;
        else if (sm.stat === 'teamLifesteal') lifesteal += sm.value;
        else if (sm.stat === 'teamCrit') critChance += sm.value;
        else if (sm.stat === 'teamExecute') executeThreshold = Math.max(executeThreshold, sm.value);
      }
    }

    const baseStarHp = Math.round(p.def.hp * starScale);
    const baseStarAtk = p.def.isRelicTile ? 0 : Math.round(p.def.atk * starScale);
    const maxHp = Math.round((baseStarHp + flatHpBonus) * (1 + hpPct));

    // Order Domain Shield uses FINAL maxHp (fixed P0 bug!)
    if (domainTierMap.order >= 1) {
      shield += Math.round(maxHp * domainValMap.order);
    }
    if (isClarity) shield = Math.round(shield * 1.12);
    if (isMadness) shield = Math.round(shield * 0.65);

    // Cap starting shield to maxHp * 0.78 (prevents infinite cheese while rewarding Bastion + Order + Relic builds!)
    const rawShield = Math.round(shield);
    const maxShield = Math.round(maxHp * 0.78);
    shield = Math.min(maxShield, rawShield);
    const conduitMult = +((p.def.isRelicTile ? forgeMult : 1) * (1 + (p.slot.star - 1) * 0.30) * (p.tileType === 'nexus' ? 1.5 : 1.0)).toFixed(2);

    const atk = p.def.isRelicTile ? 0 : Math.round(baseStarAtk * (1 + atkPct));
    const atkSpeed = p.def.isRelicTile ? 0 : +(p.def.atkSpeed * (1 + atkSpeedPct)).toFixed(2);

    return {
      uid: `P_${p.r}_${p.c}_${p.def.id}`,
      r: p.r,
      c: p.c,
      star: p.slot.star,
      tileType: p.tileType,
      taunt,
      def: p.def,
      maxHp,
      hp: maxHp,
      shield,
      maxShield,
      atk,
      baseAtk: baseStarAtk,
      atkSpeed,
      baseAtkSpeed: p.def.atkSpeed,
      critChance: Math.min(0.95, critChance),
      critMult,
      thunderCritDmgAdd,
      lifesteal,
      executeThreshold,
      executeBonusPct,
      bonusChain,
      bonusBurn,
      bonusPoison,
      frostSlow,
      pierceBonus,
      corruptionScale: mods.corruptionScale || 0,
      onCritTeamShield: Math.round(mods.onCritTeamShield || 0),
      onCritBurn: Math.round(mods.onCritBurn || 0),
      onKillAtk: Math.round(mods.onKillAtk || 0),
      onKillResetCd: (mods.onKillResetCd || 0) > 0,
      dodgeChance: (domainTierMap.trickster >= 1 && p.def.domains.includes('trickster')) ? domainValMap.trickster : 0,
      damageDealt: 0,
      incomingLinkCount,
      resonanceMult,
      // Transparent Spatial Conduit Contribution Attribution across ALL buff categories (capped at 0.78)
      conduitShare: (() => {
        if (sources.length === 0 || p.def.isRelicTile) return 0;
        const safeBaseHp = Math.max(1, baseStarHp);
        const safeBaseAtk = Math.max(1, baseStarAtk);
        const boostFactor =
          Math.max(0, mods.atkPct || 0) +
          Math.max(0, mods.atkSpeedPct || 0) * 0.85 +
          Math.max(0, mods.critChance || 0) * 0.65 +
          Math.max(0, mods.executeBonusPct || 0) * 0.45 +
          Math.max(0, mods.bonusChain || 0) * 0.22 +
          Math.max(0, mods.bonusBurn || 0) * 0.012 +
          Math.max(0, mods.bonusPoison || 0) * 0.010 +
          Math.max(0, mods.lifesteal || 0) * 0.70 +
          (Math.max(0, mods.shield || 0) / safeBaseHp) * 0.60 +
          (Math.max(0, mods.flatHp || 0) / safeBaseHp) * 0.65 +
          Math.max(0, mods.frostSlow || 0) * 0.55 +
          Math.max(0, mods.zodiacHaste || 0) * 0.80 +
          Math.max(0, mods.onCritBurn || 0) * 0.014 +
          (Math.max(0, mods.onCritTeamShield || 0) / safeBaseHp) * 1.10 +
          (Math.max(0, mods.onKillAtk || 0) / safeBaseAtk) * 0.85 +
          ((mods.onKillResetCd || 0) > 0 ? 0.14 : 0) +
          Math.max(0, mods.corruptionScale || 0) * corrRatio * 0.90;
        return boostFactor > 0 ? Math.min(0.78, boostFactor / (1 + boostFactor)) : 0;
      })(),
      conduitShieldGranted: Math.round(mods.shield || 0),
      conduitHpGranted: Math.round(mods.flatHp || 0),
      conduitSourceNames: sources.map(s => s.fromName),
      conduitMult,
      breakdown: {
        baseAtk: baseStarAtk,
        bonusAtk: Math.max(0, atk - baseStarAtk),
        conduitSources: sources,
        incomingLinkCount,
        resonanceMult,
        engravings: p.slot.engravings || [],
        tileType: p.tileType,
        shieldCapped: rawShield > maxShield,
        rawShield,
      },
    };
  });

  return {
    placedCount: placed.length,
    activeDomains,
    domainTierMap,
    domainValMap,
    domainsById,
    activeFates,
    links,
    maxIncomingLinks,
    hubUnitCount,
    computedUnits,
    totalZodiacHaste,
    initialSnapEnergy,
    effectiveStartCorr,
    abyssTileBonusCorr,
  };
}

/**
 * Deterministic-ready 60fps / headless real-time autobattler engine (v0.4)
 */
export class BattleEngine {
  /**
   * Callers should pass `applyEclipseWaveModifier(waveDef, eclipseLevel)` once
   * prior to construction; `eclipseLevel` is stored on `this.eclipseLevel` without double-applying.
   */
  constructor({ boardState, waveDef, zodiacsDef, corruption = 20, avatarId = 'prometheus', banterOverride = null, tutorialSnapBoost = false, zodiacEnabled = true, eclipseLevel = 0 }) {
    this.boardState = boardState;
    this.waveDef = waveDef;
    this.eclipseLevel = eclipseLevel;
    this.zodiacsDef = zodiacsDef;
    this.avatarId = avatarId;
    this.baseCorruption = boardState.effectiveStartCorr ?? corruption;
    this.corruption = this.baseCorruption;
    this.wasMadnessAtStart = this.baseCorruption >= 70;
    this.time = 0;
    this.finished = false;
    this.winner = null;
    this.comboCount = 0;
    this.maxSingleHit = 0;

    // Zodiac & Chronos timers
    this.zodiacEnabled = zodiacEnabled;
    this.zodiacIndex = zodiacEnabled ? 0 : -1;
    this.zodiacTimer = 0;
    this.openingZodiacAnnounced = false;
    this.chronosTimer = 0;
    const arcaneSpeed = 1 + (boardState.domainValMap?.arcane || 0);
    this.zodiacInterval = Math.max(2.0, 5.0 / (arcaneSpeed + (boardState.totalZodiacHaste || 0)));
    // Task 003: Tutorial Wave 1 ONLY charges SPACE in 7–9s; Run 2+ & Wave 2+ remain normal (~10s)!
    this.snapChargeMult = arcaneSpeed * (tutorialSnapBoost ? 1.15 : 1.0);

    // Active Vessel Intervention (Spacebar) — balanced ~10s recharge
    this.snapEnergy = Math.min(100, boardState.initialSnapEnergy || 0);
    this.snapReady = this.snapEnergy >= 100;

    // Boss DreamCollapse telegraph state (honors waveDef ability.interval, e.g. 6.5s Run 1 / 5.6s Eclipse +1)
    const dreamBoss = (waveDef.enemies || []).find(e => e.ability?.type === 'DreamCollapse');
    this.bossAbilityTimer = dreamBoss?.ability?.interval ?? 6.5;
    this.bossTelegraphTimer = 0;
    this.bossTelegraphMax = dreamBoss?.ability?.telegraph ?? 2.2;
    this.bossWarned = false;

    this.fxEvents = [];
    this.log = [];

    this.allies = boardState.computedUnits.map(u => ({
      ...u,
      side: 'player',
      alive: true,
      cd: 0.3 + Math.random() * 0.25,
      hitCount: 0,
      lunge: 0,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      slowPct: 0,
      burnStacks: 0,
      burnDetonateCd: 0,
      poisonStacks: 0,
      healingReduced: 0,
      vulnerable: 1.0,
      vulnerableTimer: 0,
      regenerated: false,
      bossExecuted: false,
      bonusBattleAtk: 0,
      chronosSpdBonus: 0,
    }));

    this.createEnemyRuntime = (e) => ({
      uid: `E_${e.id}`,
      id: e.id,
      name: locEnemyName(e),
      sprite: e.sprite,
      side: 'enemy',
      r: e.pos[0],
      c: e.pos[1],
      maxHp: e.hp,
      hp: e.hp,
      shield: 0,
      maxShield: Math.round(e.hp * 0.5),
      atk: e.atk,
      atkSpeed: e.atkSpeed,
      isBossUnit: !!e.isBossUnit,
      ability: e.ability || null,
      onDeath: e.onDeath || null,
      alive: true,
      cd: 0.5 + Math.random() * 0.3,
      hitCount: 0,
      lunge: 0,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      slowPct: 0,
      burnStacks: 0,
      burnDetonateCd: 0,
      poisonStacks: 0,
      healingReduced: 0,
      vulnerable: 1.0,
      vulnerableTimer: 0,
      regenerated: false,
      bossExecuted: false,
      bonusBattleAtk: 0,
      chronosSpdBonus: 0,
    });

    this.enemies = waveDef.enemies.map(e => this.createEnemyRuntime(e));
    this.pendingReinforcements = (waveDef.reinforcements || []).map(r => ({ ...r, spawned: false }));

    // Task 007: Spatial Conduit Contribution Tracking
    this.conduitBonusDamage = 0;
    this.conduitBonusShield = 0;
    this.conduitBonusHp = 0;
    this.conduitBySource = {};
    for (const a of this.allies) {
      if (a.conduitShieldGranted > 0) this.conduitBonusShield += a.conduitShieldGranted;
      if (a.conduitHpGranted > 0) this.conduitBonusHp += a.conduitHpGranted;
      const srcs = a.conduitSourceNames || [];
      if (srcs.length > 0) {
        const shPer = (a.conduitShieldGranted || 0) / srcs.length;
        const hpPer = (a.conduitHpGranted || 0) / srcs.length;
        for (const nm of srcs) {
          if (!this.conduitBySource[nm]) this.conduitBySource[nm] = { dmg: 0, shield: 0, hp: 0 };
          this.conduitBySource[nm].shield += shPer;
          this.conduitBySource[nm].hp += hpPer;
        }
      }
    }

    this.dotTimer = 0;
    const introLine = banterOverride || waveDef.banter;
    if (introLine) this.log.push(introLine);
  }

  getActiveZodiac() {
    if (this.zodiacIndex < 0) return null;
    return this.zodiacsDef[this.zodiacIndex % this.zodiacsDef.length];
  }

  // Dynamic in-battle corruption bonus delta (fixes AbyssalPulse self-harm bug!)
  getDynamicCorrAtkBonus(unit) {
    if (unit.side !== 'player') return 0;
    const baseRatio = this.baseCorruption / 100;
    const curRatio = Math.min(1, this.corruption / 100);
    const deltaRatio = Math.max(0, curRatio - baseRatio);
    let bonus = deltaRatio * (unit.corruptionScale || 0);
    if (this.boardState.domainTierMap?.eldritch >= 1) {
      bonus += deltaRatio * (this.boardState.domainValMap.eldritch || 0);
    }
    if (!this.wasMadnessAtStart && this.corruption >= 70) bonus += 0.26;
    return bonus;
  }

  getDynamicMadnessSpdBonus(unit) {
    if (unit.side !== 'player') return 0;
    return (!this.wasMadnessAtStart && this.corruption >= 70) ? 0.32 : 0;
  }

  addShield(unit, rawAmount) {
    if (!unit.alive || rawAmount <= 0) return;
    let amt = rawAmount;
    if (unit.side === 'player') {
      if (this.corruption <= 30) amt *= 1.12;
      else if (this.corruption >= 70) amt *= 0.65;
    }
    const prev = unit.shield;
    unit.shield = Math.min(unit.maxShield, Math.round(unit.shield + amt));
    const gained = unit.shield - prev;
    if (gained >= 15) {
      this.fxEvents.push({ type: 'shieldGain', targetUid: unit.uid, amount: gained });
    }
  }

  healUnit(unit, rawAmount) {
    if (!unit.alive || rawAmount <= 0) return;
    let amt = rawAmount;
    if (unit.healingReduced > 0) amt *= (1 - unit.healingReduced);
    if (unit.side === 'player' && this.corruption >= 70) amt *= 0.65;
    const prev = unit.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + Math.round(amt));
    const healed = unit.hp - prev;
    if (healed >= 8) {
      this.fxEvents.push({ type: 'healText', targetUid: unit.uid, amount: healed });
    }
  }

  // 3-Avatar Distinct Active Intervention [SPACE] + Boss Telegraph Interrupt!
  triggerVesselSnap() {
    if (!this.snapReady || this.finished) return false;
    this.snapEnergy = 0;
    this.snapReady = false;

    const liveEnemies = this.enemies.filter(e => e.alive);
    const liveAllies = this.allies.filter(a => a.alive && !a.def.isRelicTile);
    const teamAtkSum = liveAllies.reduce((s, a) => s + a.atk, 0);

    // Interrupt Boss DreamCollapse telegraph if active!
    let interrupted = false;
    if (this.bossTelegraphTimer > 0) {
      this.bossTelegraphTimer = 0;
      this.bossWarned = false;
      this.bossAbilityTimer = 7.5;
      interrupted = true;
      for (const e of liveEnemies.filter(x => x.isBossUnit)) {
        e.vulnerable = Math.max(e.vulnerable, 1.35);
        e.vulnerableTimer = Math.max(e.vulnerableTimer, 4.0);
      }
      this.log.unshift(pick(
        '星使瞬斷成功打斷克蘇魯【夢境坍縮】！Boss 陷入 4 秒易傷 (+35%)！',
        'Herald Snap INTERRUPTED Cthulhu\'s [Dream Collapse]! Boss is Vulnerable (+35% DMG) for 4s!'
      ));
    }

    if (this.avatarId === 'prometheus') {
      // Avatar 1: Prometheus Spark — Detonate all Burn + add Burn + Team Flame Shield!
      let totalDetonated = 0;
      for (const e of liveEnemies) {
        e.burnStacks += 18;
        const burst = Math.round(e.burnStacks * 15 + teamAtkSum * 0.55);
        totalDetonated += burst;
        e.burnStacks = Math.floor(e.burnStacks * 0.4);
        if (!e.isBossUnit) e.stunTimer = Math.max(e.stunTimer, 0.9);
        else { e.slowTimer = 2.0; e.slowPct = 0.35; }
        this.applyDamage(null, e, burst, { isCrit: true, element: 'solar' });
      }
      const sh = Math.min(95, Math.round(totalDetonated * 0.08) + 30);
      for (const a of liveAllies) this.addShield(a, sh);
      this.log.unshift(pick(
        `星使瞬斷【烈日超新星】！引爆全場灼燒造成 ${totalDetonated} 傷害並賦予 ${sh} 聖火盾！`,
        `Herald Snap [Solar Supernova]! Detonated Burn for ${totalDetonated} DMG & granted +${sh} Team Shield!`
      ));
      this.fxEvents.push({ type: 'snapBurst', style: 'solar', interrupted });
    } else if (this.avatarId === 'maat') {
      // Avatar 3: Scales of Maat — Low Corruption Heals/Shields, High Corruption Abyssal True Nuke!
      if (this.corruption < 50) {
        for (const a of liveAllies) {
          this.healUnit(a, Math.round(a.maxHp * 0.22));
          this.addShield(a, 50);
        }
        for (const e of liveEnemies) {
          const dmg = Math.round(teamAtkSum * 0.65);
          if (!e.isBossUnit) e.stunTimer = Math.max(e.stunTimer, 1.0);
          else { e.slowTimer = 2.0; e.slowPct = 0.35; }
          this.applyDamage(null, e, dmg, { isCrit: false, element: 'order' });
        }
        this.log.unshift(pick(
          '星使瞬斷【真理天平・秩序】！全隊回復 22% 生命與聖盾！',
          'Herald Snap [Scales of Order]! Restored 22% Team HP + Shield!'
        ));
        this.fxEvents.push({ type: 'snapBurst', style: 'order', interrupted });
      } else {
        this.corruption = Math.min(100, this.corruption + 10);
        for (const e of liveEnemies) {
          const nuke = Math.min(e.isBossUnit ? 1850 : 9999, Math.round(e.maxHp * 0.14 + teamAtkSum * 0.45));
          if (!e.isBossUnit) e.stunTimer = Math.max(e.stunTimer, 0.9);
          else { e.slowTimer = 2.0; e.slowPct = 0.35; }
          this.applyDamage(null, e, nuke, { isCrit: true, element: 'eldritch' });
        }
        this.log.unshift(pick(
          '星使瞬斷【真理天平・深淵傾倒】！降下 14% 最大生命真實審判！',
          'Herald Snap [Abyssal Verdict]! Unleashed 14% Max HP True Damage!'
        ));
        this.fxEvents.push({ type: 'snapBurst', style: 'eldritch', interrupted });
      }
    } else {
      // Avatar 2: Thunder Walker — Scaling Thunder Volley + Instant Cooldown Reset for top 2 allies!
      const volleyDmg = Math.round(teamAtkSum * 0.95 + this.corruption * 1.4);
      for (const e of liveEnemies) {
        if (!e.isBossUnit) e.stunTimer = Math.max(e.stunTimer, 1.0);
        else { e.slowTimer = 2.0; e.slowPct = 0.35; }
        this.applyDamage(null, e, volleyDmg, { isCrit: true, element: 'thunder' });
      }
      const fastAllies = [...liveAllies].sort((a, b) => b.atk - a.atk).slice(0, 2);
      for (const a of fastAllies) { a.cd = 0; this.addShield(a, 35); }
      this.log.unshift(pick(
        `星使瞬斷【雷霆齊射】！轟出 ${volleyDmg} 範圍雷傷並重置主力冷卻！`,
        `Herald Snap [Thunder Volley]! Dealt ${volleyDmg} AoE Lightning & reset carry cooldowns!`
      ));
      this.fxEvents.push({ type: 'snapBurst', style: 'thunder', interrupted });
    }

    this.fxEvents.push({ type: 'screenShake', power: 11 });
    return true;
  }

  step(dt) {
    if (this.finished) return;
    this.time += dt;
    if (this.time >= 90) {
      this.finished = true;
      this.winner = 'enemy';
      this.log.unshift(pick('戰鬥逾時（90s）——深淵潮汐吞沒了星界祭壇！', 'Time expired (90s)—the abyssal tide swallowed the altar!'));
      return;
    }

    // 1. Zodiac Wheel Rotation (visual opening reveal for Aries at t=0.9s so it never collides with battle intro!)
    if (this.zodiacEnabled) {
      if (!this.openingZodiacAnnounced && this.time >= 0.9) {
        this.openingZodiacAnnounced = true;
        const z0 = this.getActiveZodiac();
        if (z0) this.fxEvents.push({ type: 'zodiacShift', zodiac: locZodiac(z0) });
      }
      this.zodiacTimer += dt;
      if (this.zodiacTimer >= this.zodiacInterval) {
        this.zodiacTimer -= this.zodiacInterval;
        this.zodiacIndex = (this.zodiacIndex + 1) % this.zodiacsDef.length;
        const z = this.getActiveZodiac();
        if (z) {
          const lz = locZodiac(z);
          this.fxEvents.push({ type: 'zodiacShift', zodiac: lz });
          this.log.unshift(pick(`星象輪轉【${lz.name}】：${lz.effect}`, `Zodiac Shift [${lz.name}]: ${lz.effect}`));
          if (z.id === 'taurus') {
            for (const a of this.allies) {
              if (a.alive && !a.def.isRelicTile) this.addShield(a, Math.round(a.maxHp * 0.14));
            }
          } else if (z.id === 'libra') {
            for (const a of this.allies) {
              if (a.alive && !a.def.isRelicTile) this.healUnit(a, Math.round(a.maxHp * 0.10));
            }
          } else if (z.id === 'aquarius') {
            this.snapEnergy = Math.min(100, this.snapEnergy + 35);
            if (this.snapEnergy >= 100) this.snapReady = true;
          }
        }
      }
    }

    // 2. Chronos Domain: every 5s permanent battle atkSpeed stack!
    if (this.boardState.domainTierMap?.chronos >= 1) {
      this.chronosTimer += dt;
      if (this.chronosTimer >= 5.0) {
        this.chronosTimer -= 5.0;
        const inc = this.boardState.domainValMap.chronos || 0.14;
        for (const a of this.allies) {
          if (a.alive && !a.def.isRelicTile) a.chronosSpdBonus += inc;
        }
        this.log.unshift(pick(
          `時間神職共鳴：全隊攻速永久 +${Math.round(inc * 100)}%！`,
          `Chronos Domain: Team Attack Speed permanently +${Math.round(inc * 100)}%!`
        ));
      }
    }

    // 3. Snap Energy Passive Charge (~10s/charge)
    if (!this.snapReady) {
      this.snapEnergy = Math.min(100, this.snapEnergy + dt * 5.2 * this.snapChargeMult);
      if (this.snapEnergy >= 100) this.snapReady = true;
    }

    // 4. Boss DreamCollapse Telegraph & Execution
    const boss = this.enemies.find(e => e.alive && e.ability?.type === 'DreamCollapse');
    if (boss && boss.stunTimer <= 0) {
      if (this.bossTelegraphTimer > 0) {
        this.bossTelegraphTimer -= dt;
        if (this.bossTelegraphTimer <= 0) {
          this.bossTelegraphTimer = 0;
          this.bossWarned = false;
          this.bossAbilityTimer = boss.ability.interval || 7.5;
          const baseDmg = boss.ability.baseDmg || 95;
          const pctDmg = boss.ability.hpPctDmg || 0.12;
          this.log.unshift(pick(
            '克蘇魯發動【夢境坍縮】！全場承受高額破盾深淵衝擊！',
            'Cthulhu unleashed [Dream Collapse]! Heavy shield-breaking abyssal shockwave!'
          ));
          this.fxEvents.push({ type: 'bossWave', from: boss.uid });
          this.fxEvents.push({ type: 'screenShake', power: 14 });
          for (const a of this.allies.filter(x => x.alive && !x.def.isRelicTile)) {
            const total = Math.round(baseDmg + a.maxHp * pctDmg);
            this.applyDamage(boss, a, total, { isCrit: false, element: 'eldritch', shieldBreakMult: 1.5 });
          }
        }
      } else {
        this.bossAbilityTimer -= dt;
        if (this.bossAbilityTimer <= 0) {
          this.bossTelegraphMax = boss.ability.telegraph || 2.2;
          this.bossTelegraphTimer = this.bossTelegraphMax;
          this.bossWarned = true;
          this.log.unshift(pick(
            '警告！克蘇魯正在蓄力【夢境坍縮】(2.2s) — 按 [SPACE] 立刻打斷！',
            'WARNING! Cthulhu is charging [Dream Collapse] (2.2s) — Press [SPACE] to interrupt!'
          ));
          this.fxEvents.push({ type: 'bossWarn', from: boss.uid });
        }
      }
    }

    // 5. DoTs, Wild Regen & Madness Drain (1s tick)
    this.dotTimer += dt;
    if (this.dotTimer >= 1.0) {
      this.dotTimer -= 1.0;
      for (const u of [...this.allies, ...this.enemies]) {
        if (!u.alive) continue;
        if (u.burnStacks > 0) {
          const solarBoost = 1 + (this.boardState.domainTierMap?.solar || 0) * 0.45;
          const burnDmg = Math.max(4, Math.round(u.burnStacks * 1.5 * solarBoost));
          u.burnStacks = Math.floor(u.burnStacks * 0.82);
          this.applyDamage(null, u, burnDmg, { isDot: true, element: 'solar' });
        }
        if (u.poisonStacks > 0 && u.alive) {
          const pDmg = Math.max(4, Math.round(u.poisonStacks * 1.35));
          u.poisonStacks = Math.floor(u.poisonStacks * 0.85);
          this.applyDamage(null, u, pDmg, { isDot: true, element: 'plague' });
        }
        if (u.side === 'player' && u.alive && !u.def.isRelicTile) {
          if (this.boardState.domainTierMap?.wild >= 1) {
            this.healUnit(u, Math.round(u.maxHp * this.boardState.domainValMap.wild));
          }
          if (this.corruption >= 70) {
            u.hp = Math.max(1, u.hp - Math.round(u.maxHp * 0.03));
          }
        }
      }
    }

    // 6. Unit Timers & Attacks
    const z = this.getActiveZodiac();
    const allUnits = [...this.allies, ...this.enemies];
    for (const u of allUnits) {
      if (!u.alive) continue;
      u.lunge = Math.max(0, u.lunge - dt * 4.5);
      u.hitFlash = Math.max(0, u.hitFlash - dt * 6);
      if (u.burnDetonateCd > 0) u.burnDetonateCd = Math.max(0, u.burnDetonateCd - dt);
      if (u.vulnerableTimer > 0) {
        u.vulnerableTimer -= dt;
        if (u.vulnerableTimer <= 0) u.vulnerable = 1.0;
      }
      if (u.stunTimer > 0) { u.stunTimer -= dt; continue; }
      if (u.slowTimer > 0) {
        u.slowTimer -= dt;
        if (u.slowTimer <= 0) u.slowPct = 0;
      }
      if (u.atk <= 0 || u.atkSpeed <= 0) continue;

      const slowFactor = Math.max(0.30, 1 - (u.slowPct || 0));
      const zodiacSpd = (u.side === 'player' && z?.id === 'aries') ? 1.30 : 1.0;

      // War Domain: scales BOTH atk AND atkSpeed by missing HP!
      let warSpdMult = 1.0;
      if (u.side === 'player' && this.boardState.domainTierMap?.war >= 1) {
        const missing10 = Math.floor((1 - u.hp / u.maxHp) * 10);
        warSpdMult += missing10 * (this.boardState.domainValMap.war || 0);
      }

      const dynMadSpd = 1 + this.getDynamicMadnessSpdBonus(u) + (u.chronosSpdBonus || 0);
      u.cd -= dt * u.atkSpeed * slowFactor * zodiacSpd * warSpdMult * dynMadSpd;
      if (u.cd <= 0) {
        u.cd = 1.0;
        this.performAttack(u, z);
      }
    }

    // 6.5 Task 006: Wave Reinforcement Spawner (triggers when Phase 1 clears OR triggerAt arrives!)
    const preAliveEnemies = this.enemies.filter(e => e.alive);
    for (const reinf of this.pendingReinforcements) {
      if (reinf.spawned) continue;
      if (preAliveEnemies.length === 0 || (reinf.triggerAt > 0 && this.time >= reinf.triggerAt)) {
        reinf.spawned = true;
        const newUids = [];
        for (const ed of reinf.enemies) {
          const rt = this.createEnemyRuntime(ed);
          this.enemies.push(rt);
          newUids.push(rt.uid);
        }
        const msg = locReinforceBanner(this.waveDef.wave, reinf.banner || '敵方增援部隊投入戰場！');
        this.log.unshift(`⚠ ${msg}`);
        this.fxEvents.push({ type: 'reinforce', banner: msg, uids: newUids });
      }
    }

    // 7. Win/Loss Termination Check
    const aliveAllies = this.allies.filter(a => a.alive && !a.def.isRelicTile);
    const aliveEnemies = this.enemies.filter(e => e.alive);
    const hasPendingReinf = this.pendingReinforcements.some(r => !r.spawned);
    if (aliveEnemies.length === 0 && !hasPendingReinf) {
      this.finished = true;
      this.winner = 'player';
    } else if (aliveAllies.length === 0) {
      this.finished = true;
      this.winner = 'enemy';
    }
  }

  // Frontline Priority Targeting (Frontmost column + Bastion Taunt + Lunar/Snipe backline sniping!)
  pickTarget(attacker, foes) {
    const live = foes.filter(f => f.alive && !(f.side === 'player' && f.def?.isRelicTile));
    if (live.length === 0) return null;

    // Lunar Domain or SnipeLowest targets lowest HP enemy
    const isLunarSniper = attacker.side === 'player' && (
      attacker.def?.ability?.type === 'SnipeLowest' ||
      (this.boardState.domainTierMap?.lunar >= 1 && attacker.def?.domains?.includes('lunar'))
    );
    if (isLunarSniper) {
      return [...live].sort((a, b) => a.hp - b.hp)[0];
    }

    if (attacker.side === 'enemy') {
      // Enemies target Bastion Taunt first, then Frontmost player column (highest c)!
      const taunters = live.filter(f => f.taunt);
      if (taunters.length > 0) return taunters[Math.floor(Math.random() * taunters.length)];
      const maxCol = Math.max(...live.map(f => f.c));
      const frontRow = live.filter(f => f.c === maxCol);
      return frontRow[Math.floor(Math.random() * frontRow.length)];
    } else {
      // Players target Frontmost enemy column (lowest c — e.g. Left/Right Tentacles at c=0 before Boss at c=1!)
      const minCol = Math.min(...live.map(f => f.c));
      const frontEnemies = live.filter(f => f.c === minCol);
      return frontEnemies[Math.floor(Math.random() * frontEnemies.length)];
    }
  }

  performAttack(attacker, activeZodiac) {
    const foes = attacker.side === 'player' ? this.enemies : this.allies;
    const target = this.pickTarget(attacker, foes);
    if (!target) return;

    // Trickster Dodge & Immediate 110% Counter-Attack!
    if (target.side === 'player' && target.dodgeChance > 0 && Math.random() < target.dodgeChance) {
      this.fxEvents.push({ type: 'damageText', targetUid: target.uid, amount: 0, isCrit: false, isDodge: true, element: 'trickster' });
      const counterDmg = Math.round(target.atk * 1.10);
      this.applyDamage(target, attacker, counterDmg, { isCrit: false, element: 'trickster' });
      return;
    }

    attacker.lunge = 1.0;
    attacker.hitCount++;

    let baseDmg = attacker.atk + (attacker.bonusBattleAtk || 0);
    if (attacker.side === 'player') {
      const dynBonus = this.getDynamicCorrAtkBonus(attacker);
      if (dynBonus > 0) baseDmg = Math.round(baseDmg * (1 + dynBonus));
    }

    // War Domain missing-HP attack scaling
    if (attacker.side === 'player' && this.boardState.domainTierMap?.war >= 1) {
      const missing10 = Math.floor((1 - attacker.hp / attacker.maxHp) * 10);
      baseDmg = Math.round(baseDmg * (1 + missing10 * (this.boardState.domainValMap.war || 0)));
    }

    // Anubis / Hela conduit executeBonusPct against targets below 50% HP!
    if (attacker.side === 'player' && attacker.executeBonusPct > 0 && target.hp < target.maxHp * 0.5) {
      baseDmg = Math.round(baseDmg * (1 + attacker.executeBonusPct));
    }

    const critRate = attacker.side === 'player'
      ? (activeZodiac?.id === 'leo' ? 1.0 : attacker.critChance)
      : 0.06;
    const isCrit = Math.random() < critRate;
    const dmg = Math.round(baseDmg * (isCrit ? (attacker.critMult || 1.65) : 1.0));
    const element = attacker.def?.domains?.[0] || 'physical';

    this.fxEvents.push({ type: 'attackArc', from: attacker.uid, to: target.uid, element });
    this.applyDamage(attacker, target, dmg, { isCrit, element });

    // Reactive Conduit: Hephaestus onCritTeamShield & onCritBurn!
    if (attacker.side === 'player' && isCrit) {
      if (attacker.onCritTeamShield > 0) {
        for (const a of this.allies) {
          if (a.alive && !a.def.isRelicTile) this.addShield(a, attacker.onCritTeamShield);
        }
      }
      if (attacker.onCritBurn > 0 && target.alive) {
        this.addBurnStacks(attacker, target, attacker.onCritBurn);
      }
    }

    if (attacker.side === 'player') {
      // Snap charge per attack (scaled by Arcane!)
      this.snapEnergy = Math.min(100, this.snapEnergy + 1.1 * this.snapChargeMult);
      if (this.snapEnergy >= 100) this.snapReady = true;

      // On-hit Burn (Solar Domain: full stacks for Solar units, 35% for non-solar allies!)
      let burnToAdd = attacker.bonusBurn || 0;
      if (this.boardState.domainTierMap?.solar >= 1) {
        const solarVal = this.boardState.domainValMap.solar || 12;
        burnToAdd += attacker.def?.domains?.includes('solar') ? solarVal : Math.round(solarVal * 0.35);
      }
      if (burnToAdd > 0 && target.alive) this.addBurnStacks(attacker, target, burnToAdd);

      // On-hit Poison (Plague Domain + Conduit + Scorpio Zodiac)
      let poisonToAdd = attacker.bonusPoison || 0;
      if (this.boardState.domainTierMap?.plague >= 1) {
        poisonToAdd += this.boardState.domainValMap.plague || 10;
      }
      if (activeZodiac?.id === 'scorpio') poisonToAdd += 12;
      if (poisonToAdd > 0 && target.alive) {
        target.poisonStacks += poisonToAdd;
        target.healingReduced = 0.50;
      }

      // On-hit Frost Slow (Frost Domain + Conduit + FrostBite)
      let slowAmt = attacker.frostSlow || 0;
      if (this.boardState.domainTierMap?.frost >= 1) {
        slowAmt = Math.max(slowAmt, this.boardState.domainValMap.frost || 0.20);
      }
      if (attacker.def?.ability?.type === 'FrostBite') {
        slowAmt = Math.max(slowAmt, attacker.def.ability.slowPct || 0.28);
      }
      if (slowAmt > 0 && target.alive) {
        target.slowTimer = 2.6;
        target.slowPct = Math.max(target.slowPct, slowAmt);
      }

      // Tempest Domain: every 3rd hit unleashes Tidal Wave AoE!
      if (this.boardState.domainTierMap?.tempest >= 1 && attacker.hitCount % 3 === 0) {
        const waveRatio = this.boardState.domainValMap.tempest || 0.55;
        for (const e of this.enemies.filter(x => x.alive)) {
          this.applyDamage(attacker, e, Math.round(baseDmg * waveRatio), { isCrit: false, element: 'tempest' });
        }
      }

      // === INDEPENDENT CHAIN LIGHTNING (Fixed P0: NEVER overwrites unit native ability!) ===
      const ab = attacker.def?.ability;
      const thunderExtra = this.boardState.domainTierMap?.thunder || 0;
      if (ab?.type === 'ChainLightning' || attacker.bonusChain > 0) {
        const baseBounces = ab?.type === 'ChainLightning' ? (ab.bounces || 2) : 0;
        const bounces = Math.min(MAX_CHAIN_DEPTH, baseBounces + (attacker.bonusChain || 0) + thunderExtra);
        const ratio = ab?.type === 'ChainLightning' ? (ab.ratio || 0.65) : 0.52;
        const chainCritBonus = isCrit ? (1 + (attacker.thunderCritDmgAdd || 0)) : 1;
        const others = this.enemies.filter(e => e.alive && e.uid !== target.uid);
        let prev = target;
        for (let i = 0; i < Math.min(bounces, others.length); i++) {
          const nxt = others[i];
          const bDmg = Math.round(dmg * ratio * chainCritBonus);
          this.fxEvents.push({ type: 'lightningArc', from: prev.uid, to: nxt.uid, element: 'thunder' });
          this.applyDamage(attacker, nxt, bDmg, { isCrit: false, element: 'thunder' });
          prev = nxt;
        }
      }

      // === UNIT NATIVE ABILITY (Independent Switch — 100% Co-Exists with bonusChain!) ===
      if (ab) {
        switch (ab.type) {
          case 'ApplyBurn': {
            const list = ab.aoe ? this.enemies.filter(e => e.alive) : (target.alive ? [target] : []);
            for (const e of list) this.addBurnStacks(attacker, e, ab.stacks || 12);
            break;
          }
          case 'ApplyPoison': {
            if (target.alive) {
              target.poisonStacks += (ab.stacks || 12);
              target.healingReduced = 0.50;
            }
            break;
          }
          case 'ShieldAllies': {
            if (attacker.hitCount % (ab.everyHits || 4) === 0) {
              const starBonus = attacker.star === 3 ? 1.6 : attacker.star === 2 ? 1.3 : 1.0;
              for (const a of this.allies) {
                if (a.alive && !a.def.isRelicTile) this.addShield(a, Math.round((ab.amount || 30) * starBonus));
              }
            }
            break;
          }
          case 'CharmWave': {
            if (attacker.hitCount % (ab.everyHits || 3) === 0) {
              const injured = [...this.allies].filter(a => a.alive && !a.def.isRelicTile).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
              if (injured) this.healUnit(injured, ab.healAmount || 50);
            }
            break;
          }
          case 'TidalWave': {
            if (attacker.hitCount % (ab.everyHits || 3) === 0) {
              for (const e of this.enemies.filter(x => x.alive)) {
                this.applyDamage(attacker, e, Math.round(baseDmg * (ab.ratio || 0.85)), { isCrit: false, element: 'tempest' });
                e.slowTimer = Math.max(e.slowTimer, 2.0);
                e.slowPct = Math.max(e.slowPct, 0.25);
              }
            }
            break;
          }
          case 'CleaveSmash': {
            const extra = this.enemies.find(e => e.alive && e.uid !== target.uid);
            if (extra) this.applyDamage(attacker, extra, Math.round(dmg * (ab.ratio || 0.5)), { isCrit: false, element: 'war' });
            break;
          }
          case 'PierceGungnir': {
            const trueDmg = Math.round((ab.bonusDmg || 34) * (attacker.star === 3 ? 1.9 : attacker.star === 2 ? 1.45 : 1.0));
            for (const e of this.enemies.filter(x => x.alive)) {
              this.applyDamage(attacker, e, trueDmg, { isCrit: false, element: 'arcane', ignoreMitigation: true });
            }
            break;
          }
          case 'TimePulse': {
            if (attacker.hitCount % (ab.everyHits || 3) === 0) {
              this.snapEnergy = Math.min(100, this.snapEnergy + (ab.snapBoost || 10));
              if (this.snapEnergy >= 100) this.snapReady = true;
            }
            break;
          }
          case 'AnkhBlessing': {
            if (attacker.hitCount % (ab.everyHits || 3) === 0) {
              for (const a of this.allies) {
                if (a.alive && !a.def.isRelicTile) {
                  this.healUnit(a, ab.heal || 35);
                  this.addShield(a, ab.shield || 25);
                }
              }
            }
            break;
          }
          case 'AbyssalPulse': {
            this.corruption = Math.min(100, this.corruption + (ab.addCorruption || 3));
            break;
          }
          default: break;
        }
      }

      // Ragnarok Wolf Fate bonus: Fenrir inherits Gungnir pierce!
      if (attacker.pierceBonus > 0) {
        for (const e of this.enemies.filter(x => x.alive)) {
          this.applyDamage(attacker, e, attacker.pierceBonus, { isCrit: false, element: 'frost', ignoreMitigation: true });
        }
      }
    }
  }

  addBurnStacks(attacker, target, stacks) {
    target.burnStacks += stacks;
    // Solar Detonation threshold (60 stacks + 2.0s per-target detonation cooldown for healthy pacing!)
    if (target.burnStacks >= 60 && target.burnDetonateCd <= 0 && target.alive) {
      const solarTier = this.boardState.domainTierMap?.solar || 0;
      const nuke = Math.round(target.burnStacks * (4.2 + solarTier * 2.2));
      target.burnStacks = 0;
      target.burnDetonateCd = 2.0;
      this.fxEvents.push({ type: 'solarDetonate', targetUid: target.uid });
      this.fxEvents.push({ type: 'screenShake', power: 7 });
      this.log.unshift(pick(
        `烈日引爆！${target.name} 周圍爆發 ${nuke} 點烈焰真傷！`,
        `Solar Detonation! ${target.name} erupts for ${nuke} AoE True DMG!`
      ));
      for (const e of this.enemies.filter(x => x.alive)) {
        const ratio = e.uid === target.uid ? 1.0 : 0.40;
        this.applyDamage(attacker, e, Math.round(nuke * ratio), { isCrit: true, element: 'solar', ignoreMitigation: true });
      }
    }
  }

  applyDamage(attacker, target, rawDmg, {
    isCrit = false,
    isDot = false,
    element = 'physical',
    shieldBreakMult = 1.0,
    ignoreMitigation = false,
    suppressText = false,
  } = {}) {
    if (!target.alive) return;
    let dmg = Math.round(rawDmg * (target.vulnerable || 1.0));

    // Bastion Domain Damage Mitigation + Damage Reflection!
    if (target.side === 'player' && !ignoreMitigation) {
      const bastionVal = this.boardState.domainValMap?.bastion || 0;
      if (bastionVal > 0) {
        const reduced = Math.round(dmg * bastionVal);
        dmg = Math.max(1, dmg - reduced);
        if (attacker && attacker.alive && !isDot) {
          this.applyDamage(null, attacker, Math.max(5, reduced), { isDot: true, element: 'bastion', ignoreMitigation: true });
        }
      }
      // Madness (70%+) Real Downside: +25% incoming damage taken!
      if (this.corruption >= 70 && !isDot) {
        dmg = Math.round(dmg * 1.25);
      }
    }

    // Shield absorption (Boss DreamCollapse breaks shields at 1.5x!)
    let shieldAbsorbed = 0;
    const prevShield = target.shield;
    if (target.shield > 0) {
      const effectiveBreak = Math.round(dmg * shieldBreakMult);
      const absorbed = Math.min(target.shield, effectiveBreak);
      shieldAbsorbed = absorbed;
      target.shield -= absorbed;
      dmg = Math.max(0, dmg - Math.round(absorbed / shieldBreakMult));
      if (prevShield > 0 && target.shield <= 0) {
        this.fxEvents.push({ type: 'shieldBreak', targetUid: target.uid });
      }
    }

    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = isDot ? 0.25 : 1.0;

    if (attacker && attacker.side === 'player') {
      attacker.damageDealt += dmg;
      if (attacker.conduitShare > 0 && attacker.conduitSourceNames?.length > 0) {
        const extraDmg = Math.round(dmg * attacker.conduitShare);
        if (extraDmg > 0) {
          this.conduitBonusDamage += extraDmg;
          const perSrc = extraDmg / attacker.conduitSourceNames.length;
          for (const nm of attacker.conduitSourceNames) {
            if (!this.conduitBySource[nm]) this.conduitBySource[nm] = { dmg: 0, shield: 0, hp: 0 };
            this.conduitBySource[nm].dmg += perSrc;
          }
        }
      }
      if (dmg > this.maxSingleHit) this.maxSingleHit = dmg;
      if (attacker.lifesteal > 0 && dmg > 0) {
        this.healUnit(attacker, Math.round(dmg * attacker.lifesteal));
      }
    }

    if (!isDot && attacker?.side === 'player') this.comboCount++;
    if (!suppressText) {
      this.fxEvents.push({
        type: 'damageText',
        attackerUid: attacker?.uid ?? null,
        targetUid: target.uid,
        amount: dmg,
        isBlocked: shieldAbsorbed > 0 && dmg === 0,
        isCrit,
        isDot,
        isExecute: false,
        isDodge: false,
        element,
        combo: this.comboCount,
      });
    }
    if (isCrit) this.fxEvents.push({ type: 'screenShake', power: 5 });

    // === CHECK DEATH FIRST (Fixed P0: Zero 0-HP HydraRegen resurrection or fake Execute!) ===
    if (target.hp <= 0) {
      target.alive = false;
      this.handleDeath(target, attacker);
      return;
    }

    // Non-lethal HydraRegen / Ammit Enrage trigger (once when below 50% HP while ALIVE!)
    if (target.ability?.type === 'HydraRegen' && !target.regenerated && target.hp < target.maxHp * 0.5) {
      target.regenerated = true;
      const healPct = target.ability.healPct || 0.22;
      this.healUnit(target, Math.round(target.maxHp * healPct));
      target.atk += (target.ability.atkBuff || 20);
      target.atkSpeed = +(target.atkSpeed * (1 + (target.ability.spdBuff || 0.25))).toFixed(2);
      this.log.unshift(pick(
        `${target.name} 狂暴再生！回復生命並大幅強化攻速與攻擊！`,
        `${target.name} Enraged Regeneration! Restored HP and surged ATK & Speed!`
      ));
      this.fxEvents.push({ type: 'screenShake', power: 8 });
    }

    // Underworld Execute Check (alive targets below threshold!)
    if (attacker && attacker.side === 'player' && attacker.executeThreshold > 0) {
      if (target.hp / target.maxHp <= attacker.executeThreshold) {
        if (!target.isBossUnit) {
          target.hp = 0;
          target.alive = false;
          this.fxEvents.push({ type: 'damageText', attackerUid: attacker?.uid ?? null, targetUid: target.uid, amount: 0, isCrit: true, isDot: false, isExecute: true, isDodge: false, element: 'underworld' });
          // Underworld Domain heals ALL allies 10% on execute!
          if (this.boardState.domainTierMap?.underworld >= 1) {
            for (const a of this.allies) {
              if (a.alive && !a.def.isRelicTile) this.healUnit(a, Math.round(a.maxHp * 0.10));
            }
          }
          this.handleDeath(target, attacker);
        } else if (!target.bossExecuted) {
          // Against Boss: Once per Boss, trigger 220% ATK True Execute Burst!
          target.bossExecuted = true;
          const bossBurst = Math.round(attacker.atk * 2.20);
          this.log.unshift(pick(
            `冥死裁決重創 ${target.name}，造成 ${bossBurst} 點處決真傷！`,
            `Underworld Verdict struck ${target.name} for ${bossBurst} Execute True DMG!`
          ));
          this.fxEvents.push({ type: 'damageText', attackerUid: attacker?.uid ?? null, targetUid: target.uid, amount: bossBurst, isCrit: true, isDot: false, isExecute: true, isDodge: false, element: 'underworld' });
          this.applyDamage(attacker, target, bossBurst, { isCrit: true, element: 'underworld', ignoreMitigation: true, suppressText: true });
        }
      }
    }
  }

  handleDeath(victim, killer) {
    this.fxEvents.push({ type: 'unitDeath', uid: victim.uid, side: victim.side });
    if (killer && killer.side === 'player' && killer.alive) {
      if (killer.def?.ability?.type === 'SoulHarvest') {
        this.healUnit(killer, killer.def.ability.healOnKill || 45);
      }
      // Hades Conduit: +14 battle ATK on kill!
      if (killer.onKillAtk > 0) {
        killer.bonusBattleAtk += killer.onKillAtk;
      }
      // Anubis Reactive Conduit: immediate attack cooldown reset on kill!
      if (killer.onKillResetCd) {
        killer.cd = 0;
      }
      // Behemoth Domain: +12% maxHp & ATK on kill!
      if (this.boardState.domainTierMap?.behemoth >= 1 && killer.def?.domains?.includes('behemoth')) {
        const hpGain = Math.round(killer.maxHp * 0.12);
        killer.maxHp += hpGain;
        killer.maxShield = Math.round(killer.maxHp * 0.78);
        killer.hp += hpGain;
        killer.bonusBattleAtk += Math.round(killer.atk * 0.12);
      }
    }

    if (victim.onDeath === 'WeakenBoss') {
      for (const e of this.enemies.filter(x => x.alive && x.isBossUnit)) {
        e.vulnerable = 1.35;
        e.vulnerableTimer = 99;
        this.log.unshift(pick(
          '左觸手斬斷！克蘇魯承受傷害永久提升 +35%！',
          'Left Tentacle severed! Cthulhu permanently takes +35% more damage!'
        ));
      }
    } else if (victim.onDeath === 'RefillSnap') {
      this.snapEnergy = 100;
      this.snapReady = true;
      this.log.unshift(pick(
        '右觸手斬斷！星使干預瞬間充能完畢 [SPACE]！',
        'Right Tentacle severed! Herald Snap [SPACE] instantly charged to 100%!'
      ));
    }
  }

  getConduitReport() {
    let topHubName = '';
    let topScore = 0;
    let topRec = null;
    for (const [nm, rec] of Object.entries(this.conduitBySource)) {
      const score = (rec.dmg || 0) + (rec.shield || 0) * 1.4 + (rec.hp || 0) * 1.2;
      if (score > topScore) { topScore = score; topHubName = nm; topRec = rec; }
    }
    const combatAllies = this.allies.filter(a => !a.def.isRelicTile);
    const totalAllyDmg = combatAllies.reduce((s, a) => s + (a.damageDealt || 0), 0);
    const totalBaseHp = Math.max(1, combatAllies.reduce((s, a) => s + Math.max(1, (a.maxHp || 0) - (a.conduitHpGranted || 0)), 0));
    const buffedAlliesCount = combatAllies.filter(a => (a.conduitSourceNames?.length || 0) > 0).length;
    const bonusDmg = Math.round(this.conduitBonusDamage);
    const bonusShield = Math.round(this.conduitBonusShield);
    const bonusHp = Math.round(this.conduitBonusHp);
    const sharePct = totalAllyDmg > 0 ? Math.round((bonusDmg / totalAllyDmg) * 100) : 0;
    const hubUnitCount = this.boardState.hubUnitCount ?? combatAllies.filter(a => (a.incomingLinkCount || 0) >= 2).length;
    const topHubSummary = topRec ? [
      Math.round(topRec.dmg || 0) > 0 ? pick(`額外增傷 +${Math.round(topRec.dmg)}`, `Bonus DMG +${Math.round(topRec.dmg)}`) : null,
      Math.round(topRec.shield || 0) > 0 ? pick(`賦予護盾 +${Math.round(topRec.shield)}`, `Shield +${Math.round(topRec.shield)}`) : null,
      Math.round(topRec.hp || 0) > 0 ? pick(`賦予生命 +${Math.round(topRec.hp)}`, `Max HP +${Math.round(topRec.hp)}`) : null,
    ].filter(Boolean).join(' · ') : '';
    return {
      linkCount: this.boardState.links?.length || 0,
      hubUnitCount,
      bonusDmg,
      totalDmg: totalAllyDmg,
      sharePct,
      bonusShield,
      bonusHp,
      dmgSharePct: sharePct,
      shieldBoostPct: Math.round((bonusShield / totalBaseHp) * 100),
      hpBoostPct: Math.round((bonusHp / totalBaseHp) * 100),
      buffedAlliesCount,
      topHubName,
      mvpName: topHubName,
      topHubSummary,
    };
  }

  consumeFx() {
    const out = this.fxEvents;
    this.fxEvents = [];
    return out;
  }
}
