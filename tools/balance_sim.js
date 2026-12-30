// Comprehensive Regression, C# Schema Validator & Monte Carlo Balance Gate
// Verifies ALL acceptance criteria from the 6-Agent Roundtable Meeting & Task 001+!

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { GRID_SIZE, rotateDir, formatConduitDesc, computeBoardState, applyEclipseWaveModifier, BattleEngine } from '../engine/combat.js';
import { GAME_VERSION, GAME_VERSION_TAG } from '../engine/version.js';
import { configureAltarLevels, ALTAR_LEVELS, isCellUnlockedAtLevel, getMaxAllowedTier, rollStructuredShop } from '../engine/shopPool.js';
import { PORTRAIT_FILES, getPortraitUrl } from '../assets/portraits.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const load = (f) => JSON.parse(fs.readFileSync(path.join(rootDir, 'data', f), 'utf8'));

const units = load('units.json');
const domains = load('domains.json');
const fates = load('fates.json');
const zodiacs = load('zodiacs.json');
const waves = load('waves.json');
const spoils = load('spoils.json');
const sideBranches = load('sideBranches.json');
const altarLevels = load('altarLevels.json');
configureAltarLevels(altarLevels);

const unitsById = Object.fromEntries(units.map(u => [u.id, u]));
const domainsById = Object.fromEntries(domains.map(d => [d.id, d]));

// ============================================================================
// 1. GODOT 4 C# STRONGLY-TYPED JSON SCHEMA & PORTRAIT COMPLETENESS GATE
// ============================================================================
assert.equal(domains.length, 18, 'Must have all 18 Divine Domains');
assert.ok(units.length >= 26, 'Must have 26 base-slice units covering all 18 domains');
assert.equal(waves.length, 4, 'Must have 4 campaign waves');
assert.equal(sideBranches.length, 3, 'Must have 3 realm side branches (Greek/Norse/Egypt)');

const TIER_COST_MAP = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 7 };
for (const u of units) {
  assert.equal(u.cost, TIER_COST_MAP[u.tier], `Unit ${u.id} tier ${u.tier} must cost ${TIER_COST_MAP[u.tier]}G`);
  if (u.tier === 1) assert.equal(u.domains.length, 1, `Tier 1 unit ${u.id} must have strictly 1 domain`);
  assert.ok(typeof u.abilityDesc === 'string' && u.abilityDesc.length > 4, `Unit ${u.id} missing abilityDesc`);
  assert.ok(u.ability && typeof u.ability === 'object', `Unit ${u.id} ability must be an object`);
  for (const d of u.domains) assert.ok(domainsById[d], `Unknown domain ${d} on unit ${u.id}`);
  assert.ok(fs.existsSync(path.join(rootDir, 'assets', 'portraits', `${u.id}.jpg`)), `Missing .jpg portrait for unit ${u.id}`);
}

// Verify Task 001: Single-source version sync across package.json, index.html, README.md, engine/version.js
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const readmeMd = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');
assert.equal(pkg.version, GAME_VERSION, 'package.json version must match engine/version.js');
assert.ok(indexHtml.includes(`(${GAME_VERSION_TAG})`), `index.html title must include (${GAME_VERSION_TAG})`);
assert.ok(indexHtml.includes(`id="titleVersionTag">${GAME_VERSION_TAG}<`), `index.html titleVersionTag must match ${GAME_VERSION_TAG}`);
assert.ok(readmeMd.includes(`(${GAME_VERSION_TAG})`), `README.md must match (${GAME_VERSION_TAG})`);

// Verify Task 001: Dynamic directional conduit text across ALL 4 rotations!
assert.equal(formatConduitDesc(unitsById.heracles, 0), '上方單位最大生命 +75');
assert.equal(formatConduitDesc(unitsById.heracles, 1), '右方單位最大生命 +75');
assert.equal(formatConduitDesc(unitsById.heracles, 2), '下方單位最大生命 +75');
assert.equal(formatConduitDesc(unitsById.heracles, 3), '左方單位最大生命 +75');
assert.equal(formatConduitDesc(unitsById.achilles, 0), '右方單位獲得 +15% 全能吸血');
assert.equal(formatConduitDesc(unitsById.achilles, 1), '下方單位獲得 +15% 全能吸血');
assert.equal(formatConduitDesc(unitsById.achilles, 2), '左方單位獲得 +15% 全能吸血');
assert.equal(formatConduitDesc(unitsById.achilles, 3), '上方單位獲得 +15% 全能吸血');
assert.ok(formatConduitDesc(unitsById.herald_vessel, 0).startsWith('上下相鄰單位'));
assert.ok(formatConduitDesc(unitsById.herald_vessel, 1).startsWith('左右相鄰單位'));
assert.ok(formatConduitDesc(unitsById.aphrodite, 0).startsWith('左右相鄰單位'));
assert.ok(formatConduitDesc(unitsById.aphrodite, 1).startsWith('上下相鄰單位'));
assert.ok(formatConduitDesc(unitsById.zeus, 0).startsWith('右方與下方單位'));
assert.ok(formatConduitDesc(unitsById.zeus, 1).startsWith('下方與左方單位'));
assert.ok(formatConduitDesc(unitsById.athena, 0).startsWith('上、右、下方單位'));
assert.ok(formatConduitDesc(unitsById.athena, 1).startsWith('右、下、左方單位'));
assert.ok(formatConduitDesc(unitsById.mjolnir_altar, 1).startsWith('【神器祭壇格】四周相鄰單位'));
for (const u of units) {
  for (let rot = 0; rot < 4; rot++) {
    const text = formatConduitDesc(u, rot);
    assert.ok(text.length > 4 && !text.includes('指向單位') && !text.includes('指向相鄰單位'), `Dynamic text failed on ${u.id} rot=${rot}: ${text}`);
  }
}

// Verify ALL 18 domains are achievable at Tier 1+ within the 26-unit pool!
for (const d of domains) {
  assert.equal(d.tierValues.length, d.tiers.length, `Domain ${d.id} tierValues must match tiers length`);
  const count = units.filter(u => u.domains.includes(d.id)).length;
  assert.ok(count >= d.tiers[0], `Domain ${d.id} needs ${d.tiers[0]} units to activate T1, but only has ${count}!`);
}

// Verify Fates, Spoils, Waves, SideBranches C# strict typing + enemy portraits
for (const f of fates) {
  assert.ok(Array.isArray(f.statMods), `Fate ${f.id} must use typed statMods array`);
  assert.ok(f.targetUnitId === null || typeof f.targetUnitId === 'string', `Fate ${f.id} targetUnitId must be string|null`);
}
for (const sp of spoils) {
  assert.ok(Array.isArray(sp.statMods), `Spoil ${sp.id} must use typed statMods array`);
  assert.equal(typeof sp.grantGold, 'number', `Spoil ${sp.id} missing numeric grantGold`);
}
for (const w of waves) {
  for (const e of w.enemies) {
    assert.ok(e.ability === null || typeof e.ability === 'object', `Enemy ${e.id} ability must be object|null`);
    assert.ok(fs.existsSync(path.join(rootDir, 'assets', 'portraits', `${e.sprite}.jpg`)), `Missing .jpg portrait for enemy ${e.sprite}`);
  }
}
for (const br of sideBranches) {
  assert.ok(Array.isArray(br.choices) && br.choices.length >= 1, `SideBranch ${br.id} must define choices`);
  assert.ok(br.eliteWave && Array.isArray(br.eliteWave.enemies), `SideBranch ${br.id} must define eliteWave`);
  assert.ok(br.rewardRelic && Array.isArray(br.rewardRelic.statMods), `SideBranch ${br.id} rewardRelic must use SpoilDef schema`);
}

// Altar Lv.1->5 Tile Counts
const expectedTiles = [9, 13, 17, 21, 25];
ALTAR_LEVELS.forEach((cfg, idx) => {
  let unlocked = 0;
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      if (isCellUnlockedAtLevel(r, c, cfg.level)) unlocked++;
  assert.equal(unlocked, expectedTiles[idx], `Altar Lv.${cfg.level} must unlock ${expectedTiles[idx]} tiles`);
});

// ============================================================================
// 2. 1,000-ROLL SHOPPOOL ANTI-EXPLOIT & ZERO-LEAK STRESS TEST
// ============================================================================
for (let i = 0; i < 400; i++) {
  // Test A: Lv.1 Act I with topDomains matching T5 Zeus/T3 Athena -> MUST NEVER leak T3-T5!
  const act1Shop = rollStructuredShop({
    allUnits: units,
    unlockedRealms: new Set(['greek']),
    currentRealm: 'greek',
    banishedIds: new Set(['heracles']),
    altarLevel: 1,
    topDomains: ['thunder', 'order'],
    ownedCounts: { zeus: { 1: 2, 2: 0 }, athena: { 1: 2, 2: 0 } },
    waveIndex: 0,
  });
  assert.equal(act1Shop.length, 4);
  for (const o of act1Shop) {
    const def = unitsById[o.unitId];
    assert.ok(def.pantheon === 'greek' || def.pantheon === 'vessel', `Act I leaked locked realm ${def.pantheon}`);
    assert.ok(def.tier <= 2, `Lv.1 shop leaked T${def.tier} unit ${def.id}!`);
    assert.notEqual(def.id, 'heracles', 'Banished unit leaked!');
  }

  // Test B: Lv.2 Act II Norse when player BANISHES all low-tier Norse (einherjar + loki) -> MUST NOT force T4/T5!
  const banishExploitShop = rollStructuredShop({
    allUnits: units,
    unlockedRealms: new Set(['greek', 'norse']),
    currentRealm: 'norse',
    banishedIds: new Set(['einherjar', 'loki']),
    altarLevel: 2,
    topDomains: ['thunder'],
    ownedCounts: {},
    waveIndex: 1,
  });
  for (const o of banishExploitShop) {
    const def = unitsById[o.unitId];
    assert.ok(def.tier <= getMaxAllowedTier(2), `Banish exploit bypassed Lv.2 cap and leaked T${def.tier} ${def.id}!`);
  }

  // Test C: Lv.5 3★ exclusion
  const lv5Shop = rollStructuredShop({
    allUnits: units,
    unlockedRealms: new Set(['greek', 'norse', 'egypt']),
    currentRealm: 'egypt',
    maxedUnitIds: new Set(['ra']),
    altarLevel: 5,
    topDomains: ['solar'],
    ownedCounts: { zeus: { 1: 0, 2: 2 } },
    waveIndex: 3,
  });
  assert.equal(lv5Shop.length, 5);
  for (const o of lv5Shop) assert.notEqual(o.unitId, 'ra', '3★ maxed Ra must be excluded from shop!');
}

// ============================================================================
// 3. COMBAT ENGINE P0 BUG REGRESSION ASSERTIONS
// ============================================================================
// 3A. Rotation check
assert.equal(rotateDir('up', 1), 'right');
assert.equal(rotateDir('right', 1), 'down');

// 3B. bonusChain MUST NOT overwrite Athena ShieldAllies or Ra ApplyBurn!
{
  const g = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  g[1][1] = { unitId: 'zeus', star: 1, rot: 0, engravings: [] };
  g[2][1] = { unitId: 'athena', star: 1, rot: 0, engravings: [] };
  g[1][2] = { unitId: 'ra', star: 1, rot: 0, engravings: [] };
  const bs = computeBoardState(g, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 20 });
  const eng = new BattleEngine({ boardState: bs, waveDef: waves[3], zodiacsDef: zodiacs, corruption: 20 });
  for (let t = 0; t < 120; t++) eng.step(0.05);
  const maxBurnOnEnemies = Math.max(...eng.enemies.map(e => e.burnStacks));
  assert.ok(maxBurnOnEnemies > 0, 'Ra linked to Zeus bonusChain MUST still apply burn!');
  const athenaUnit = eng.allies.find(a => a.def.id === 'athena');
  assert.ok(athenaUnit.hitCount >= 4, 'Athena should attack at least 4 times in 6s');
}

// 3C. Ammit/HydraRegen MUST NOT resurrect from 0 HP on lethal hit!
{
  const g = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  g[2][2] = { unitId: 'zeus', star: 3, rot: 0, engravings: [] };
  const bs = computeBoardState(g, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 20 });
  const eng = new BattleEngine({ boardState: bs, waveDef: waves[2], zodiacsDef: zodiacs, corruption: 20 });
  const ammit = eng.enemies.find(e => e.ability?.type === 'HydraRegen');
  eng.applyDamage(eng.allies[0], ammit, 99999, { isCrit: true });
  assert.equal(ammit.alive, false, 'Lethal damage MUST kill HydraRegen boss cleanly without resurrecting!');
  assert.equal(ammit.hp, 0);
}

// 3D. Left Tentacle permanent vulnerable MUST NOT be shortened by Spacebar Interrupt!
{
  const g = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  g[2][2] = { unitId: 'zeus', star: 2, rot: 0, engravings: [] };
  const bs = computeBoardState(g, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 20 });
  const eng = new BattleEngine({ boardState: bs, waveDef: waves[3], zodiacsDef: zodiacs, corruption: 20, avatarId: 'thunder' });
  const leftT = eng.enemies.find(e => e.id === 'tentacle_left');
  const boss = eng.enemies.find(e => e.isBossUnit);
  eng.applyDamage(eng.allies[0], leftT, 99999);
  assert.equal(boss.vulnerableTimer, 99);
  eng.snapEnergy = 100; eng.snapReady = true; eng.bossTelegraphTimer = 1.5;
  eng.triggerVesselSnap();
  assert.equal(boss.vulnerableTimer, 99, 'Spacebar interrupt must preserve Left Tentacle permanent vulnerable!');
  assert.ok(Object.keys(PORTRAIT_FILES).length >= 34 && getPortraitUrl('zeus').endsWith('.jpg'));
  for (const bg of ['title_bg.jpg', 'world_map.jpg', 'arena_greek.jpg', 'arena_norse.jpg', 'arena_egypt.jpg', 'arena_rlyeh.jpg']) {
    assert.ok(fs.existsSync(path.join(rootDir, 'assets', 'bg', bg)), `Missing 16:9 backdrop ${bg}`);
  }
}

console.log('✅ ALL Schema, 34 Portraits, 18 Domains, 1200-Roll ShopPool & P0 Bug Regression Tests PASSED!');

// ============================================================================
// 4. REALISTIC MONTE CARLO BALANCE MATRIX (ALL 6-AGENT TARGET BANDS!)
// ============================================================================
function makeGrid(entries) {
  const g = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  for (const [r, c, unitId, star = 1, rot = 0, engravings = []] of entries) {
    g[r][c] = { unitId, star, rot, engravings };
  }
  return g;
}

const goldenFleece = spoils.find(s => s.id === 'golden_fleece');
const zeusBolt = spoils.find(s => s.id === 'zeus_bolt_equip');
const scarab = spoils.find(s => s.id === 'scarab_cartouche');
const bookDead = spoils.find(s => s.id === 'book_of_dead');

const starter3 = computeBoardState(makeGrid([
  [2, 1, 'herald_vessel', 1], [1, 2, 'achilles', 1], [2, 2, 'heracles', 1],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 18 });

const naked4 = computeBoardState(makeGrid([
  [2, 1, 'herald_vessel', 1], [1, 2, 'achilles', 1], [2, 2, 'heracles', 1], [1, 1, 'artemis', 1],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 20 });

const mid5 = computeBoardState(makeGrid([
  [2, 1, 'herald_vessel', 1], [1, 2, 'athena', 1], [2, 2, 'achilles', 1], [1, 1, 'artemis', 1], [2, 3, 'einherjar', 1],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 25, globalRelics: [goldenFleece] });

const mid5Strong = computeBoardState(makeGrid([
  [2, 1, 'herald_vessel', 2], [1, 2, 'athena', 1], [2, 2, 'achilles', 2], [1, 1, 'artemis', 1], [2, 3, 'thor', 1],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 25, globalRelics: [goldenFleece] });

const w3Pure1 = computeBoardState(makeGrid([
  [2, 1, 'herald_vessel', 1], [1, 2, 'athena', 1], [2, 2, 'achilles', 1], [1, 1, 'artemis', 1], [2, 3, 'einherjar', 1], [3, 2, 'heracles', 1],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 25 });

const w3Mixed2 = computeBoardState(makeGrid([
  [1, 1, 'zeus', 1], [1, 2, 'thor', 2], [2, 1, 'athena', 2], [2, 2, 'mjolnir_altar', 1], [2, 3, 'achilles', 2], [3, 2, 'einherjar', 2],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 30, globalRelics: [goldenFleece] });

const thunderEnd = computeBoardState(makeGrid([
  [1, 1, 'zeus', 2, 0, [zeusBolt]], [1, 2, 'thor', 2], [2, 1, 'athena', 2], [2, 2, 'mjolnir_altar', 1],
  [2, 3, 'odin', 2], [1, 3, 'ra', 2], [3, 2, 'anubis', 2],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 25, globalRelics: [goldenFleece, bookDead] });

const solarEnd = computeBoardState(makeGrid([
  [1, 2, 'ra', 2], [2, 2, 'sekhmet', 2, 0, [scarab]], [2, 1, 'hephaestus', 2], [1, 1, 'apollo', 2],
  [2, 3, 'athena', 2], [3, 2, 'isis', 2], [3, 1, 'mummy_guard', 2],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 22, globalRelics: [goldenFleece] });

const underworldEnd = computeBoardState(makeGrid([
  [1, 1, 'hades', 2], [1, 2, 'anubis', 2], [2, 1, 'hela', 2], [2, 2, 'fenrir', 2],
  [2, 3, 'athena', 2], [1, 3, 'isis', 2], [3, 2, 'herald_vessel', 2],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 35, globalRelics: [goldenFleece, bookDead] });

const madnessEnd = computeBoardState(makeGrid([
  [1, 1, 'herald_vessel', 3], [1, 2, 'hades', 2], [2, 1, 'zeus', 2], [2, 2, 'thor', 2],
  [2, 3, 'sekhmet', 2], [1, 3, 'anubis', 2], [3, 2, 'poseidon', 2],
]), { unitsById, domainsDef: domains, fatesDef: fates, corruption: 78, globalRelics: [bookDead] });

const scenarios = [
  // Task 003: W1 tutorial 4x1★ (3 starter + 1 shop unit) targets 25–35s & 85–100% WR without SPACE; W2–W4 untouched!
  { label: 'W1 開局 3×1★ 盜火起手', wave: waves[0], board: starter3, corr: 18, avatar: 'prometheus', minWR: 85, maxWR: 100 },
  { label: 'W1 教學 4×1★ (買1單位・不按SPACE)', wave: waves[0], board: naked4, corr: 18, avatar: 'prometheus', minWR: 90, maxWR: 100, minAvgT: 25, maxAvgT: 35, tutSnapCheck: true },
  { label: 'W2 5×1★ 過渡陣容', wave: waves[1], board: mid5, corr: 25, avatar: 'thunder', minWR: 45, maxWR: 90 },
  { label: 'W2 5×混2★ 老手成型陣容', wave: waves[1], board: mid5Strong, corr: 25, avatar: 'thunder', minWR: 85, maxWR: 100, minAvgT: 15, maxAvgT: 25 },
  { label: 'W3 埃及菁英 vs 6×純1★ (負面驗收)', wave: waves[2], board: w3Pure1, corr: 25, avatar: 'prometheus', minWR: 0, maxWR: 25 },
  { label: 'W3 埃及菁英 vs 6×混2★', wave: waves[2], board: w3Mixed2, corr: 30, avatar: 'thunder', minWR: 60, maxWR: 100, minAvgT: 12, maxAvgT: 19 },
  { label: 'W4 克蘇魯 vs 4×1★裸裝 (反碾壓負面驗收!)', wave: waves[3], board: naked4, corr: 20, avatar: 'thunder', minWR: 0, maxWR: 5 },
  { label: 'W4 克蘇魯 vs 雷霆成型流 [斷招]', wave: waves[3], board: thunderEnd, corr: 25, avatar: 'thunder', minWR: 70, maxWR: 100, minAvgT: 14, maxAvgT: 26 },
  { label: 'W4 克蘇魯 vs 太陽引爆流 [斷招]', wave: waves[3], board: solarEnd, corr: 22, avatar: 'prometheus', minWR: 65, maxWR: 100, minAvgT: 13, maxAvgT: 26 },
  { label: 'W4 克蘇魯 vs 冥死霜寒流 [斷招]', wave: waves[3], board: underworldEnd, corr: 35, avatar: 'maat', minWR: 65, maxWR: 100, minAvgT: 14, maxAvgT: 28 },
  { label: 'W4 克蘇魯 vs 78%瘋狂深淵流 [斷招]', wave: waves[3], board: madnessEnd, corr: 78, avatar: 'maat', minWR: 60, maxWR: 100, minAvgT: 12, maxAvgT: 26 },
];

console.log('\n⚔️ Running 1,100 Headless Monte Carlo Battles across 4 Archetypes, Task 003 W1 Pacing, v0.8.0 W2/W3/W4 Pacing & Negative Gates...');
let failedGates = [];
for (const sc of scenarios) {
  let wins = 0, totalTime = 0, totalAlive = 0, totalSnapAt = 0;
  const runs = 100;
  for (let i = 0; i < runs; i++) {
    const eng = new BattleEngine({
      boardState: sc.board,
      waveDef: sc.wave,
      zodiacsDef: zodiacs,
      corruption: sc.corr,
      avatarId: sc.avatar,
      tutorialSnapBoost: !!sc.tutSnapCheck,
    });
    let ticks = 0;
    let firstSnapAt = -1;
    while (!eng.finished && ticks < 2500) {
      if (firstSnapAt < 0 && eng.snapReady) firstSnapAt = eng.time;
      // Smart player uses Spacebar to interrupt Boss Telegraph or when ready on normal waves (unless sc.tutSnapCheck tests no-SPACE win!)
      if (!sc.tutSnapCheck && eng.snapReady) {
        if (!sc.wave.isBoss || eng.bossTelegraphTimer > 0 || eng.time > 9) eng.triggerVesselSnap();
      }
      eng.step(0.05);
      ticks++;
    }
    assert.ok(eng.finished, `Battle [${sc.label}] must terminate cleanly`);
    if (eng.winner === 'player') wins++;
    totalTime += eng.time;
    totalAlive += eng.allies.filter(a => a.alive && !a.def.isRelicTile).length;
    totalSnapAt += firstSnapAt > 0 ? firstSnapAt : eng.time;
  }
  const avgT = totalTime / runs;
  const avgSnap = totalSnapAt / runs;
  const wrOk = wins >= sc.minWR && wins <= sc.maxWR;
  const timeOk = (sc.minAvgT == null || avgT >= sc.minAvgT) && (sc.maxAvgT == null || avgT <= sc.maxAvgT);
  const snapOk = !sc.tutSnapCheck || (avgSnap >= 7.0 && avgSnap <= 9.0);
  const ok = wrOk && timeOk && snapOk;
  const mark = ok ? '✅' : '⚠️';
  const snapNote = sc.tutSnapCheck ? ` | SnapAt=${avgSnap.toFixed(1)}s (目標 7-9s)` : '';
  console.log(`   ${mark} ${sc.label}: WR=${wins}% (目標 ${sc.minWR}-${sc.maxWR}%) | Avg=${avgT.toFixed(1)}s | Surv=${(totalAlive / runs).toFixed(1)}${snapNote}`);
  if (!wrOk) failedGates.push(`${sc.label}: WR=${wins}% not in [${sc.minWR}, ${sc.maxWR}]`);
  if (!timeOk) failedGates.push(`${sc.label}: Avg=${avgT.toFixed(1)}s not in [${sc.minAvgT}, ${sc.maxAvgT}]`);
  if (!snapOk) failedGates.push(`${sc.label}: SnapAt=${avgSnap.toFixed(1)}s not in [7.0, 9.0]`);
}

// Verify Run 2 (tutorialSnapBoost=false) returns to normal (~9-11s) SPACE charge rate!
{
  const engTut = new BattleEngine({ boardState: naked4, waveDef: waves[0], zodiacsDef: zodiacs, corruption: 18, avatarId: 'prometheus', tutorialSnapBoost: true });
  const engNorm = new BattleEngine({ boardState: naked4, waveDef: waves[0], zodiacsDef: zodiacs, corruption: 18, avatarId: 'prometheus', tutorialSnapBoost: false });
  assert.ok(engTut.snapChargeMult > engNorm.snapChargeMult, 'Tutorial Wave 1 snapChargeMult must exceed normal Run 2 rate');
}

// Verify Task 006 (Wave 1 two-phase reinforcements spawn all 6 enemies) & Task 007 (Spatial Conduit Contribution report)
{
  const engW1 = new BattleEngine({ boardState: naked4, waveDef: waves[0], zodiacsDef: zodiacs, corruption: 18, avatarId: 'prometheus', tutorialSnapBoost: true });
  assert.strictEqual(engW1.enemies.length, 3, 'Task 006: Wave 1 must open with 3 vanguard enemies');
  assert.strictEqual(engW1.pendingReinforcements.length, 1, 'Task 006: Wave 1 must stage 1 Phase 2 reinforcement batch');
  assert.strictEqual(engW1.pendingReinforcements[0].enemies.length, 3, 'Task 006: Phase 2 batch must contain 3 reinforcement enemies');
  let sawReinforceFx = false;
  let steps = 0;
  while (!engW1.finished && steps < 2500) {
    engW1.step(0.05);
    if (engW1.fxEvents.some(fx => fx.type === 'reinforce')) sawReinforceFx = true;
    steps++;
  }
  assert.ok(engW1.finished, 'Task 006: Wave 1 reinforcement battle must terminate cleanly');
  assert.ok(sawReinforceFx, 'Task 006: Wave 1 must emit a reinforce FX event when Phase 2 arrives');
  assert.strictEqual(engW1.enemies.length, 6, 'Task 006: Wave 1 must have spawned all 6 enemies across Phase 1 + Phase 2');
  assert.ok(engW1.pendingReinforcements.every(r => r.spawned), 'Task 006: All reinforcements must have spawned by Wave 1 end');

  const engConduit = new BattleEngine({ boardState: thunderEnd, waveDef: waves[3], zodiacsDef: zodiacs, corruption: 25, avatarId: 'thunder' });
  for (let s = 0; s < 400 && !engConduit.finished; s++) engConduit.step(0.05);
  const rep = engConduit.getConduitReport();
  assert.ok(rep.bonusDmg > 0, `Task 007: Linked thunderEnd board must report conduit bonusDmg > 0 (got ${rep.bonusDmg})`);
  assert.ok(rep.dmgSharePct > 0 && rep.dmgSharePct <= 100, `Task 009B: dmgSharePct must be in (0, 100] (got ${rep.dmgSharePct})`);
  assert.strictEqual(rep.sharePct, rep.dmgSharePct, 'v0.8.0: sharePct must match dmgSharePct');
  assert.strictEqual(rep.mvpName, rep.topHubName, 'v0.8.0: mvpName must match topHubName');
  assert.ok(rep.totalDmg >= rep.bonusDmg && rep.totalDmg > 0, 'v0.8.0: totalDmg must be populated and >= bonusDmg');
  assert.ok(rep.hubUnitCount >= 1, `v0.8.0: thunderEnd must have >=1 multi-link hub unit (got ${rep.hubUnitCount})`);
  assert.ok(rep.topHubName && rep.topHubName.length > 0 && rep.topHubSummary.length > 0, 'Task 009B: Conduit report must identify topHubName & topHubSummary');
  console.log(`✅ Task 006 (Wave 1 2-Phase Reinforcements: 3+3 enemies) & Task 007/009B/v0.8.0 (Conduit Telemetry: +${rep.bonusDmg}/${rep.totalDmg} dmg (${rep.sharePct}%), hubs=${rep.hubUnitCount}, +${rep.bonusShield} shield (+${rep.shieldBoostPct}%), MVP=${rep.mvpName} [${rep.topHubSummary}]) PASSED!`);
}

// Verify v0.8.0: Wave 2–3 Pacing Curve (No 5.5x ATK cliff, W2 HP >= W1 HP, W2/W3 reinforcements) & Multi-Link Resonance + Attribution
{
  const waveTotalHp = (w) => w.enemies.reduce((s, e) => s + e.hp, 0) + (w.reinforcements || []).reduce((s, r) => s + r.enemies.reduce((rs, e) => rs + e.hp, 0), 0);
  const waveMaxAtk = (w) => Math.max(...w.enemies.map(e => e.atk), ...(w.reinforcements || []).flatMap(r => r.enemies.map(e => e.atk)));
  const w1Hp = waveTotalHp(waves[0]), w2Hp = waveTotalHp(waves[1]), w3Hp = waveTotalHp(waves[2]);
  const w1Atk = waveMaxAtk(waves[0]), w2Atk = waveMaxAtk(waves[1]), w3Atk = waveMaxAtk(waves[2]);
  const w2AtkRatio = w2Atk / w1Atk;
  assert.ok(w2Hp >= w1Hp, `v0.8.0: W2 total HP (${w2Hp}) must be >= W1 total HP (${w1Hp}) (no HP drop cliff!)`);
  assert.ok(w3Hp > w2Hp, `v0.8.0: W3 total HP (${w3Hp}) must exceed W2 total HP (${w2Hp})`);
  assert.ok(w2AtkRatio <= 3.2, `v0.8.0: W2 max ATK / W1 max ATK (${w2AtkRatio.toFixed(2)}x) must be <= 3.2x (eliminates 5.5x cliff!)`);
  assert.ok((waves[1].reinforcements?.length || 0) >= 1 && waves[1].reinforcements[0].triggerAt > 0, 'v0.8.0: W2 must include Phase 2 reinforcements');
  assert.ok((waves[2].reinforcements?.length || 0) >= 1 && waves[2].reinforcements[0].triggerAt > 0, 'v0.8.0: W3 must include mid-fight reinforcements');
  console.log(`✅ v0.8.0 Wave Curve Gate: W1(${w1Hp} HP, maxATK ${w1Atk}) -> W2(${w2Hp} HP, maxATK ${w2Atk}, ${w2AtkRatio.toFixed(2)}x) -> W3(${w3Hp} HP, maxATK ${w3Atk}) PASSED!`);

  // Verify Multi-Link Resonance (1 link=1.0x, 2 links=1.15x, 3 links=1.30x) & defensive/utility attribution > 0
  const defResGrid = makeGrid([
    [2, 2, 'zeus', 1, 0],
    [1, 2, 'athena', 1, 0],      // ['up','down','right'] -> points down -> shield
    [2, 1, 'achilles', 1, 0],    // ['right'] -> points right -> lifesteal
    [3, 2, 'heracles', 1, 0],    // ['up'] -> points up -> flatHp
  ]);
  const bsRes3 = computeBoardState(defResGrid, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 20 });
  const center = bsRes3.computedUnits.find(u => u.r === 2 && u.c === 2);
  assert.strictEqual(center.incomingLinkCount, 3, 'v0.8.0: Center unit must report 3 incoming links');
  assert.strictEqual(center.resonanceMult, 1.30, 'v0.8.0: 3 incoming links must apply 1.30x resonanceMult');
  assert.strictEqual(bsRes3.maxIncomingLinks, 3, 'v0.8.0: boardState.maxIncomingLinks must be 3');
  assert.ok(bsRes3.hubUnitCount >= 1, 'v0.8.0: boardState.hubUnitCount must count converging hubs');
  assert.ok(center.conduitShare > 0 && center.conduitShare <= 0.78, `v0.8.0: Defensive/utility links (shield+lifesteal+flatHp) must yield conduitShare in (0, 0.78] (got ${center.conduitShare})`);

  const twoLinkGrid = makeGrid([
    [2, 2, 'zeus', 1, 0],
    [1, 2, 'athena', 1, 0],      // points down -> shield
    [2, 1, 'achilles', 1, 0],    // points right -> lifesteal
  ]);
  const bsRes2 = computeBoardState(twoLinkGrid, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 20 });
  const center2 = bsRes2.computedUnits.find(u => u.r === 2 && u.c === 2);
  assert.strictEqual(center2.incomingLinkCount, 2, 'v0.8.0: Center unit must report 2 incoming links');
  assert.strictEqual(center2.resonanceMult, 1.15, 'v0.8.0: 2 incoming links must apply 1.15x resonanceMult');

  // Verify Conduit Impact A/B Benchmark (same 6 units: High-Conduit Converging Hub vs Unrotated/Isolated)
  const hubGrid = makeGrid([[2,2,'zeus',2,0],[1,2,'odin',2,0],[2,1,'thor',2,0],[3,2,'heracles',2,0],[2,3,'athena',2,2],[1,3,'achilles',2,1]]);
  const isoGrid = makeGrid([[0,0,'zeus',2,0],[0,4,'odin',2,0],[4,0,'thor',2,1],[4,4,'heracles',2,2],[0,2,'athena',2,0],[4,2,'achilles',2,2]]);
  const bsHub = computeBoardState(hubGrid, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 25 });
  const bsIso = computeBoardState(isoGrid, { unitsById, domainsDef: domains, fatesDef: fates, corruption: 25 });
  const runAB = (bs) => {
    let totalDmg = 0, totalTime = 0, totalSurv = 0, sumShare = 0, mvp = '';
    const runs = 60;
    for (let i = 0; i < runs; i++) {
      const e = new BattleEngine({ boardState: bs, waveDef: waves[2], zodiacsDef: zodiacs, corruption: 25, avatarId: 'thunder' });
      let k = 0;
      while (!e.finished && k++ < 2500) {
        if (e.snapReady) e.triggerVesselSnap();
        e.step(0.05);
      }
      const r = e.getConduitReport();
      totalDmg += r.totalDmg; totalTime += e.time; sumShare += r.sharePct; mvp = r.mvpName;
      totalSurv += e.allies.filter(a => a.alive && !a.def.isRelicTile).length;
    }
    return { dps: Math.round(totalDmg / totalTime), avgT: +(totalTime / runs).toFixed(1), surv: +(totalSurv / runs).toFixed(1), sharePct: Math.round(sumShare / runs), mvp };
  };
  const abHub = runAB(bsHub);
  const abIso = runAB(bsIso);
  assert.ok(bsHub.hubUnitCount >= 1, 'v0.8.0 A/B: Hub board must have >=1 converging hub (≥2 incoming links)');
  assert.strictEqual(bsIso.links.length, 0, 'v0.8.0 A/B: Isolated board must have 0 links');
  assert.ok(abHub.dps > abIso.dps, `v0.8.0 A/B: Hub DPS (${abHub.dps}) must beat Isolated DPS (${abIso.dps})`);
  assert.ok(abHub.sharePct > 0 && abIso.sharePct === 0, `v0.8.0 A/B: Hub sharePct (${abHub.sharePct}%) must be >0 and Isolated (${abIso.sharePct}%) must be 0`);
  const dpsLiftPct = Math.round(((abHub.dps - abIso.dps) / Math.max(1, abIso.dps)) * 100);
  console.log(`\n🔗 v0.8.0 Conduit Impact A/B Benchmark (Identical 6 Units vs W3 Elite, 60 runs each):`);
  console.log(`   ✅ High-Conduit Hub (${bsHub.links.length} links, ${bsHub.hubUnitCount} hubs, maxIn=${bsHub.maxIncomingLinks}): DPS=${abHub.dps} (+${dpsLiftPct}%) | Avg=${abHub.avgT}s | Surv=${abHub.surv} | conduitReport.sharePct=${abHub.sharePct}% | MVP=${abHub.mvp}`);
  console.log(`   ✅ Unrotated / Isolated (0 links, 0 hubs): DPS=${abIso.dps} | Avg=${abIso.avgT}s | Surv=${abIso.surv} | conduitReport.sharePct=${abIso.sharePct}%`);
}

// ============================================================================
// 4B. v0.8.2 ECLIPSE +1 & ENEMY TACTICAL METADATA GATE
// ============================================================================
{
  const hasCjk = (s) => /[\u4e00-\u9fff]/.test(String(s || ''));
  const i18nEnCheck = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'i18n_en.json'), 'utf8'));

  // A. Run 1 untouched (deep-equal, no mutation) + tactical metadata presence & CJK-free EN
  for (const w of waves) {
    const untouched = applyEclipseWaveModifier(w, 0);
    assert.deepStrictEqual(untouched, w, `v0.8.2: applyEclipseWaveModifier(w${w.wave}, 0) must deep-equal base wave`);
    assert.notStrictEqual(untouched, w, `v0.8.2: applyEclipseWaveModifier(w${w.wave}, 0) must return a clone`);
    assert.ok(w.tacticZh && w.tacticZh.length <= 24, `v0.8.2: Wave ${w.wave} tacticZh missing or >24 chars (${w.tacticZh?.length})`);
    assert.ok(w.tacticEn && w.tacticEn.length <= 46 && !hasCjk(w.tacticEn), `v0.8.2: Wave ${w.wave} tacticEn missing, >46 chars, or contains CJK: ${w.tacticEn}`);
    assert.ok(i18nEnCheck.waves[String(w.wave)]?.tactic && !hasCjk(i18nEnCheck.waves[String(w.wave)].tactic), `v0.8.2: i18n_en wave ${w.wave} missing/CJK tactic`);
    const allWaveEnemies = [...w.enemies, ...(w.reinforcements || []).flatMap(r => r.enemies)];
    for (const e of allWaveEnemies) {
      assert.ok(['melee', 'ranged', 'boss'].includes(e.role), `v0.8.2: Enemy ${e.id} invalid role ${e.role}`);
      assert.ok(e.targetZh && e.targetEn && !hasCjk(e.targetEn), `v0.8.2: Enemy ${e.id} missing/CJK targetZh/targetEn`);
      const enTac = i18nEnCheck.enemyTactics?.[e.id];
      assert.ok(enTac && enTac.role === e.role && enTac.target && !hasCjk(enTac.target), `v0.8.2: i18n_en.enemyTactics missing/invalid for ${e.id}`);
    }

    // B. Eclipse +1 scaling, non-overlapping remixed positions & Cthulhu interval tightening
    const ec = applyEclipseWaveModifier(w, 1);
    assert.strictEqual(ec.eclipseLevel, 1);
    assert.strictEqual(ec.enemies.length, w.enemies.length);
    const checkGroup = (origList, ecList, label) => {
      const coords = new Set();
      for (let i = 0; i < origList.length; i++) {
        assert.strictEqual(ecList[i].hp, Math.round(origList[i].hp * 1.25), `${label}: HP must scale ×1.25`);
        assert.strictEqual(ecList[i].atk, Math.round(origList[i].atk * 1.18), `${label}: ATK must scale ×1.18`);
        const [pr, pc] = ecList[i].pos;
        assert.ok(pr >= 0 && pr <= 2 && pc >= 0 && pc <= 1, `${label}: pos out of bounds [${pr},${pc}]`);
        const key = `${pr},${pc}`;
        assert.ok(!coords.has(key), `${label}: overlapping remixed coordinate ${key}`);
        coords.add(key);
        if (ecList[i].ability?.type === 'DreamCollapse') {
          assert.strictEqual(ecList[i].ability.interval, 5.6, `${label}: Cthulhu DreamCollapse interval must tighten 6.5 -> 5.6s`);
        }
      }
    };
    checkGroup(w.enemies, ec.enemies, `Eclipse W${w.wave}`);
    (w.reinforcements || []).forEach((r, ri) => checkGroup(r.enemies, ec.reinforcements[ri].enemies, `Eclipse W${w.wave} R${ri}`));
  }

  // Confirm BattleEngine stores eclipseLevel without double-applying & initializes Boss interval to 5.6s
  const ecW4 = applyEclipseWaveModifier(waves[3], 1);
  const ecEngW4 = new BattleEngine({ boardState: thunderEnd, waveDef: ecW4, zodiacsDef: zodiacs, corruption: 25, avatarId: 'thunder', eclipseLevel: 1 });
  assert.strictEqual(ecEngW4.eclipseLevel, 1, 'v0.8.2: BattleEngine must store eclipseLevel');
  assert.strictEqual(ecEngW4.bossAbilityTimer, 5.6, 'v0.8.2: Eclipse +1 Boss initial DreamCollapse timer must be 5.6s');
  assert.strictEqual(ecEngW4.enemies[0].maxHp, Math.round(waves[3].enemies[0].hp * 1.25), 'v0.8.2: BattleEngine must NOT double-apply Eclipse scaling');

  // C. Eclipse +1 Monte Carlo Gate
  const runBatch = (waveDef, board, corr, avatar, eclipseLevel = 0, runs = 100) => {
    let wins = 0, totalTime = 0, totalAlive = 0;
    for (let i = 0; i < runs; i++) {
      const e = new BattleEngine({ boardState: board, waveDef, zodiacsDef: zodiacs, corruption: corr, avatarId: avatar, eclipseLevel });
      let k = 0;
      while (!e.finished && k++ < 2500) {
        if (e.snapReady && (!waveDef.isBoss || e.bossTelegraphTimer > 0 || e.time > 9)) e.triggerVesselSnap();
        e.step(0.05);
      }
      if (e.winner === 'player') wins++;
      totalTime += e.time;
      totalAlive += e.allies.filter(a => a.alive && !a.def.isRelicTile).length;
    }
    return { wr: Math.round((wins / runs) * 100), avgT: +(totalTime / runs).toFixed(1), surv: +(totalAlive / runs).toFixed(1) };
  };

  const w2BaseTrans = runBatch(waves[1], mid5, 25, 'thunder', 0);
  const w2EcTrans = runBatch(applyEclipseWaveModifier(waves[1], 1), mid5, 25, 'thunder', 1);
  const w2EcStrong = runBatch(applyEclipseWaveModifier(waves[1], 1), mid5Strong, 25, 'thunder', 1);
  const w3EcMixed = runBatch(applyEclipseWaveModifier(waves[2], 1), w3Mixed2, 30, 'thunder', 1);
  const w4EcThunder = runBatch(ecW4, thunderEnd, 25, 'thunder', 1);
  const w4EcSolar = runBatch(ecW4, solarEnd, 22, 'prometheus', 1);
  const w4EcUnder = runBatch(ecW4, underworldEnd, 35, 'maat', 1);
  const w4EcMad = runBatch(ecW4, madnessEnd, 78, 'maat', 1);

  console.log('\n🌑 v0.8.2 Eclipse +1 Gate (HP ×1.25 · ATK ×1.18 · Remixed Formations · Boss 5.6s):');
  console.log(`   W2 5×1★ 過渡陣容: Base WR=${w2BaseTrans.wr}% Surv=${w2BaseTrans.surv} → Eclipse+1 WR=${w2EcTrans.wr}% Surv=${w2EcTrans.surv} Avg=${w2EcTrans.avgT}s`);
  console.log(`   W2 5×混2★ 成型陣容: Eclipse+1 WR=${w2EcStrong.wr}% Avg=${w2EcStrong.avgT}s Surv=${w2EcStrong.surv}`);
  console.log(`   W3 6×混2★ 埃及菁英: Eclipse+1 WR=${w3EcMixed.wr}% Avg=${w3EcMixed.avgT}s Surv=${w3EcMixed.surv}`);
  console.log(`   W4 克蘇魯 vs 雷霆成型: Eclipse+1 WR=${w4EcThunder.wr}% Avg=${w4EcThunder.avgT}s Surv=${w4EcThunder.surv}`);
  console.log(`   W4 克蘇魯 vs 太陽引爆: Eclipse+1 WR=${w4EcSolar.wr}% Avg=${w4EcSolar.avgT}s Surv=${w4EcSolar.surv}`);
  console.log(`   W4 克蘇魯 vs 冥死霜寒: Eclipse+1 WR=${w4EcUnder.wr}% Avg=${w4EcUnder.avgT}s Surv=${w4EcUnder.surv}`);
  console.log(`   W4 克蘇魯 vs 78%瘋狂: Eclipse+1 WR=${w4EcMad.wr}% Avg=${w4EcMad.avgT}s Surv=${w4EcMad.surv}`);

  if (!(w2EcTrans.wr < w2BaseTrans.wr || w2EcTrans.surv < w2BaseTrans.surv)) {
    failedGates.push(`Eclipse+1 W2 5×1★ must be noticeably harder (Base WR=${w2BaseTrans.wr}%/Surv=${w2BaseTrans.surv} vs Ec WR=${w2EcTrans.wr}%/Surv=${w2EcTrans.surv})`);
  }
  for (const [name, res] of [
    ['Eclipse+1 W2 5×混2★', w2EcStrong],
    ['Eclipse+1 W3 6×混2★', w3EcMixed],
    ['Eclipse+1 W4 雷霆成型', w4EcThunder],
    ['Eclipse+1 W4 太陽引爆', w4EcSolar],
    ['Eclipse+1 W4 冥死霜寒', w4EcUnder],
    ['Eclipse+1 W4 78%瘋狂', w4EcMad],
  ]) {
    if (res.wr < 60) failedGates.push(`${name}: WR=${res.wr}% < 60%`);
  }
}

// Verify Task 010B (Complete English i18n Coverage: 26 units, 18 domains, 6 zodiacs, 8 spoils, 10 fates, 4 waves + enemies, 3 side branches)
{
  const i18nEn = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'i18n_en.json'), 'utf8'));
  const hasCjk = (s) => /[\u4e00-\u9fff]/.test(String(s || ''));
  for (const u of units) {
    const enU = i18nEn.units[u.id];
    assert.ok(enU && enU.name && enU.conduitBody && enU.abilityDesc && enU.lore, `i18n_en missing unit fields for ${u.id}`);
    assert.ok(!hasCjk(enU.name) && !hasCjk(enU.conduitBody) && !hasCjk(enU.abilityDesc), `i18n_en unit ${u.id} leaked CJK`);
  }
  for (const d of domains) {
    assert.ok(i18nEn.domains[d.id]?.name && i18nEn.domains[d.id]?.bonusDesc, `i18n_en missing domain ${d.id}`);
  }
  for (const z of zodiacs) {
    assert.ok(i18nEn.zodiacs[z.id]?.name && i18nEn.zodiacs[z.id]?.effect, `i18n_en missing zodiac ${z.id}`);
  }
  for (const s of spoils) {
    assert.ok(i18nEn.spoils[s.id]?.name && i18nEn.spoils[s.id]?.desc, `i18n_en missing spoil ${s.id}`);
  }
  for (const f of fates) {
    assert.ok(i18nEn.fates[f.id]?.name && i18nEn.fates[f.id]?.desc, `i18n_en missing fate ${f.id}`);
  }
  for (const w of waves) {
    assert.ok(i18nEn.waves[String(w.wave)]?.title && i18nEn.waves[String(w.wave)]?.act, `i18n_en missing wave ${w.wave}`);
    if ((w.reinforcements || []).length > 0) {
      assert.ok(i18nEn.waves[String(w.wave)]?.reinforceBanner && !hasCjk(i18nEn.waves[String(w.wave)].reinforceBanner), `i18n_en missing/CJK reinforceBanner for wave ${w.wave}`);
    }
    for (const e of w.enemies) assert.ok(i18nEn.enemies[e.id], `i18n_en missing enemy ${e.id}`);
    for (const r of (w.reinforcements || [])) {
      for (const e of r.enemies) assert.ok(i18nEn.enemies[e.id] && !hasCjk(i18nEn.enemies[e.id]), `i18n_en missing/CJK reinforcement enemy ${e.id}`);
    }
  }
  for (const b of sideBranches) {
    assert.ok(i18nEn.sideBranches[b.id]?.name && i18nEn.sideBranches[b.id]?.chapters?.length === 3, `i18n_en missing sideBranch ${b.id}`);
  }
  const shopPoolSrc = fs.readFileSync(path.join(rootDir, 'engine', 'shopPool.js'), 'utf8');
  const badgeLines = shopPoolSrc.split('\n').filter(l => /badge\s*=/.test(l));
  const dynamicBadges = badgeLines.flatMap(l => [...l.matchAll(/'([^']*[\u4e00-\u9fff][^']*)'/g)].map(m => m[1]));
  assert.ok(dynamicBadges.length >= 4, `Expected >=4 dynamic shopPool badges (found ${dynamicBadges.length})`);
  for (const bTxt of new Set(dynamicBadges)) {
    assert.ok(i18nEn.shopBadges?.[bTxt] && !hasCjk(i18nEn.shopBadges[bTxt]), `i18n_en.shopBadges missing EN translation for dynamic shopPool badge: ${bTxt}`);
  }
  console.log(`✅ Task 010B (100% EN i18n coverage + ${Object.keys(i18nEn.shopBadges || {}).length} dynamic shopPool badges) PASSED!`);
}

if (failedGates.length > 0) {
  console.error('\n❌ Balance gates need tuning:\n - ' + failedGates.join('\n - '));
  process.exit(1);
}
console.log('\n🎉 ALL 1,100+ battles & ALL Task 001–010 + v0.8.0 + 6-Agent acceptance balance gates PASSED!');
