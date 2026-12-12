// Six-Layer Anti-Bloat ShopPoolManager & Altar Lv.1-5 Progression System (v0.4)
// Pure ES Module — Strict Tier-Bucket Rolling, Zero Tier Leakage, Soft Deduplication, 3★ Exclusion!

export const DEFAULT_ALTAR_CONFIG = {
  levels: [
    { level: 1, upgradeCost: 6,  deployCap: 4, shopSlots: 4, tileCount: 9,  tierOdds: [0.70, 0.30, 0.00, 0.00, 0.00], twoStarChance: 0.00, label: '中心 3×3 (9格)' },
    { level: 2, upgradeCost: 10, deployCap: 5, shopSlots: 4, tileCount: 13, tierOdds: [0.40, 0.40, 0.20, 0.00, 0.00], twoStarChance: 0.05, label: '十字外環 (13格)' },
    { level: 3, upgradeCost: 12, deployCap: 6, shopSlots: 4, tileCount: 17, tierOdds: [0.20, 0.35, 0.30, 0.15, 0.00], twoStarChance: 0.15, label: '星界外環 (17格)' },
    { level: 4, upgradeCost: 16, deployCap: 7, shopSlots: 5, tileCount: 21, tierOdds: [0.10, 0.20, 0.30, 0.30, 0.10], twoStarChance: 0.25, label: '21格＋5商店槽' },
    { level: 5, upgradeCost: 0,  deployCap: 8, shopSlots: 5, tileCount: 25, tierOdds: [0.05, 0.15, 0.25, 0.30, 0.25], twoStarChance: 0.38, label: '全25格・T5傳說降臨' },
  ],
  unlockRings: {
    2: [[0, 2], [2, 0], [2, 4], [4, 2]],
    3: [[0, 1], [0, 3], [1, 0], [1, 4]],
    4: [[3, 0], [3, 4], [4, 1], [4, 3]],
    5: [[0, 0], [0, 4], [4, 0], [4, 4]],
  },
};

export let ALTAR_LEVELS = DEFAULT_ALTAR_CONFIG.levels;
let UNLOCK_RING_MAP = buildRingMap(DEFAULT_ALTAR_CONFIG.unlockRings);

function buildRingMap(unlockRings) {
  const m = new Map();
  for (const [lvlStr, coords] of Object.entries(unlockRings)) {
    const lvl = Number(lvlStr);
    for (const [r, c] of coords) m.set(`${r},${c}`, lvl);
  }
  return m;
}

export function configureAltarLevels(altarData) {
  if (!altarData?.levels) return;
  ALTAR_LEVELS = altarData.levels;
  if (altarData.unlockRings) UNLOCK_RING_MAP = buildRingMap(altarData.unlockRings);
}

export function isCellUnlockedAtLevel(r, c, altarLevel = 1) {
  if (r >= 1 && r <= 3 && c >= 1 && c <= 3) return true;
  const req = UNLOCK_RING_MAP.get(`${r},${c}`);
  return req ? altarLevel >= req : false;
}

export function getAltarConfig(level) {
  return ALTAR_LEVELS[Math.max(0, Math.min(ALTAR_LEVELS.length - 1, level - 1))];
}

export function getMaxAllowedTier(altarLevel) {
  const cfg = getAltarConfig(altarLevel);
  return cfg.tierOdds.reduce((mx, p, idx) => (p > 0 ? idx + 1 : mx), 1);
}

/**
 * Generates structured 4-to-5 slot shop offers using Strict Tier-Bucket Rolling:
 * - ALL slots strictly enforce maxAllowedTier BEFORE rolling (ZERO Slot 1 or Banish tier leaks!)
 * - Never leaks locked realms even when banished pool is empty
 * - Soft-deduplicates offers within the same shop roll
 * - Excludes already-3★ maxed units
 * - Supports both 1★ and 2★ near-merge weighting
 */
export function rollStructuredShop({
  allUnits,
  unlockedRealms,
  currentRealm,
  banishedIds = new Set(),
  maxedUnitIds = new Set(),
  altarLevel = 1,
  topDomains = [],
  ownedCounts = {},
  waveIndex = 0,
  rng = Math.random,
}) {
  const cfg = getAltarConfig(altarLevel);
  const maxAllowedTier = getMaxAllowedTier(altarLevel);

  const isRealmOpen = (u) => u.pantheon === 'vessel' || unlockedRealms.has(u.pantheon);
  const realmPool = allUnits.filter(u => isRealmOpen(u) && !maxedUnitIds.has(u.id));
  const nonBanished = realmPool.filter(u => !banishedIds.has(u.id));
  // Never leak locked realms: if player banished everything, fall back only to unlocked realmPool
  const baseEligible = nonBanished.length > 0 ? nonBanished : (realmPool.length > 0 ? realmPool : allUnits.filter(isRealmOpen));

  // HARD TIER GATE applied globally across all slots!
  const tierEligibleAll = baseEligible.filter(u => (u.tier || 1) <= maxAllowedTier);
  const globalSafePool = tierEligibleAll.length > 0
    ? tierEligibleAll
    : baseEligible.filter(u => (u.tier || 1) === Math.min(...baseEligible.map(x => x.tier || 1)));

  const pickDesiredTier = () => {
    const roll = rng();
    let acc = 0;
    for (let i = 0; i < cfg.tierOdds.length; i++) {
      acc += cfg.tierOdds[i];
      if (roll < acc) return i + 1;
    }
    return maxAllowedTier;
  };

  // Strict tier bucket selection: exact tier first, then nearest LOWER tier (never above maxAllowedTier!)
  const selectStrictBucket = (pool, desiredTier) => {
    const clamped = Math.min(desiredTier, maxAllowedTier);
    const exact = pool.filter(u => (u.tier || 1) === clamped);
    if (exact.length > 0) return exact;
    for (let t = clamped - 1; t >= 1; t--) {
      const lower = pool.filter(u => (u.tier || 1) === t);
      if (lower.length > 0) return lower;
    }
    for (let t = clamped + 1; t <= maxAllowedTier; t++) {
      const upper = pool.filter(u => (u.tier || 1) === t);
      if (upper.length > 0) return upper;
    }
    return pool;
  };

  const weightedPick = (pool, weightFn) => {
    const weights = pool.map(u => Math.max(0.1, weightFn(u)));
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = rng() * sum;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  };

  const nearMergeWeight = (u) => {
    const rec = ownedCounts[u.id];
    if (!rec) return 1.0;
    if (typeof rec === 'number') return rec >= 2 ? 3.0 : 1.0;
    return (rec[1] >= 2 || rec[2] >= 2) ? 3.0 : 1.0;
  };

  const offers = [];
  const pickedIds = new Set();

  const deduplicatePool = (pool) => {
    const fresh = pool.filter(u => !pickedIds.has(u.id));
    return fresh.length > 0 ? fresh : pool;
  };

  for (let slotIdx = 0; slotIdx < cfg.shopSlots; slotIdx++) {
    const desiredTier = pickDesiredTier();
    let candidatePool = globalSafePool;
    let badge = '';
    let star = 1;
    let isFrontierDiscount = false;

    if (slotIdx === 0) {
      // Slot 0: Current Frontier Realm Reinforcement (STRICTLY capped at maxAllowedTier!)
      const realmSafe = globalSafePool.filter(u => u.pantheon === currentRealm);
      if (realmSafe.length > 0) {
        candidatePool = realmSafe;
        badge = waveIndex >= 1 ? '新域援軍' : '本域精選';
        isFrontierDiscount = waveIndex >= 1;
      } else {
        // Player banished all low-tier units in currentRealm -> fall back to unlocked low-tier pool (NO T5 exploit!)
        badge = '精選補強';
      }
      const twoStarOdds = waveIndex >= 1 ? Math.max(0.42, cfg.twoStarChance) : cfg.twoStarChance;
      if (rng() < twoStarOdds) star = 2;
    } else if (slotIdx === 1 && (topDomains.length > 0 || Object.keys(ownedCounts).length > 0)) {
      badge = '共鳴推薦';
      if (rng() < cfg.twoStarChance) star = 2;
    } else {
      if (rng() < cfg.twoStarChance) star = 2;
    }

    const bucket = deduplicatePool(selectStrictBucket(candidatePool, desiredTier));
    const picked = slotIdx === 1
      ? weightedPick(bucket, (u) => {
          let w = 1.0;
          if (u.domains.some(d => topDomains.includes(d))) w *= 2.5;
          w *= nearMergeWeight(u);
          return w;
        })
      : weightedPick(bucket, () => 1.0);

    pickedIds.add(picked.id);
    offers.push({
      unitId: picked.id,
      star,
      sold: false,
      banished: false,
      badge,
      isFrontierDiscount,
    });
  }
  return offers;
}
