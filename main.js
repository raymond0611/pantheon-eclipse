// Pantheon Eclipse — Vertical Slice (Single-source version via engine/version.js)
// Implements:
// - 3-Choice Starting Avatars + Protagonist herald_vessel + Random 3 Altar Terrain Tiles + [R] 90° Rotation
// - Strict Tier-Bucket ShopPool (T1-T5, Zero Leaks), Temple Interest (+2G/10G max +6G), Win Streak, Anti-Exploit Economy
// - Targeting Mode for BOTH Duplicator (strict 1★) & Engraving Bag (zero blind-slap onto Relic tiles + refund on sell)
// - Bidirectional 5-Slot Bench Drag/Drop, Live Conduit Preview, Stat Breakdown, Full PC Hotkeys
// - Realm-Locked 2-Node Side Branches (Greek/Norse/Egypt) + Cross-Run Hades Progress + 3-Branch Corruption Endings

import { GRID_SIZE, DIR_OFFSETS, getRotatedDirs, formatConduitDesc, isCellLocked, computeBoardState, BattleEngine } from './engine/combat.js';
import { GAME_VERSION_TAG } from './engine/version.js';
import { IS_PLAYTEST_BUILD, FEEDBACK_FORM_URL } from './engine/config.js';
import { configureAltarLevels, getAltarConfig, rollStructuredShop } from './engine/shopPool.js';
import { getPortraitUrl } from './assets/portraits.js';
import { UI_ICONS, getDomainIcon, getItemIcon } from './assets/icons.js';
import { BattleCanvasRenderer } from './ui/battleCanvas.js';
import { sfx } from './ui/audio.js';

const DIR_LABELS = { up: '↑上', down: '↓下', left: '←左', right: '→右' };

const TIER_META = {
  1: { label: 'T1 凡人', color: '#ADB5BD' },
  2: { label: 'T2 神眷', color: '#51CF66' },
  3: { label: 'T3 主神', color: '#4DABF7' },
  4: { label: 'T4 史詩', color: '#CC5DE8' },
  5: { label: 'T5 傳說', color: '#FFD43B' },
};

const PANTHEON_COLORS = {
  vessel: '#12B886',
  greek: '#339AF0',
  norse: '#22B8CF',
  egypt: '#F59F00',
  cthulhu: '#12B886',
};

const TERRAIN_META = {
  nexus:   { label: '聚能', cls: 'nexus',   desc: '神脈聚能格：站立單位的空間導流增幅倍率 ×1.5！' },
  abyss:   { label: '深淵', cls: 'abyss',   desc: '深淵祭品格：站立單位攻速 +35%，開戰時深淵侵蝕 +12%！' },
  bastion: { label: '壁壘', cls: 'bastion', desc: '聖盾壁壘格：強制嘲諷敵軍前排，開戰獲得 +140 護盾！' },
};

const AVATARS = [
  {
    id: 'prometheus',
    name: '盜火殘火',
    title: '普羅米修斯火種容器',
    portrait: 'herald_vessel',
    color: '#FF922B',
    snapName: '烈日超新星',
    snapDesc: '引爆敵全體灼燒造成高額真傷並賦予全隊聖火護盾；打斷 Boss 蓄力！',
    starter: ['herald_vessel', 'achilles', 'heracles'],
    startCorr: 18,
  },
  {
    id: 'thunder',
    name: '雷霆行者',
    title: '裂界風暴容器',
    portrait: 'artemis',
    color: '#FFD43B',
    snapName: '雷霆齊射',
    snapDesc: '轟出隨全隊總攻成長的雷霆齊射、重置主力冷卻並打斷 Boss 蓄力！',
    starter: ['herald_vessel', 'artemis', 'achilles'],
    startCorr: 25,
  },
  {
    id: 'maat',
    name: '杜阿特秤心者',
    title: '秩序與深淵裁決容器',
    portrait: 'medusa',
    color: '#9775FA',
    snapName: '真理天平',
    snapDesc: '低侵蝕(<50%)：全隊回血22%+聖盾；高侵蝕(≥50%)：降下14%最大生命真傷審判！',
    starter: ['herald_vessel', 'medusa', 'heracles'],
    startCorr: 35,
  },
];

const QUEST_STORAGE_KEY = 'pantheon_eclipse_side_quests_v2';
const TUT_STORAGE_KEY = 'tutorial_completed';
const RUN_SAVE_KEY = 'pantheon_eclipse_active_run_v1';
const PREFS_STORAGE_KEY = 'pe_game_prefs_v1';
const BENCH_SIZE = 5;

let DATA = { units: [], unitsById: {}, domains: [], fates: [], zodiacs: [], waves: [], spoils: [], sideBranches: [] };

const state = {
  runStarted: false,
  avatarId: 'prometheus',
  waveIndex: 0,
  hp: 50,
  maxHp: 50,
  gold: 16,
  winStreak: 0,
  corruption: 18,
  altarLevel: 1,
  upgradeDiscount: 0,
  unlockedRealms: new Set(['greek']),
  currentRealm: 'greek',
  banishedIds: new Set(),
  banishLeft: 3,
  duplicators: 1,
  engraveBag: [],
  targeting: null, // null | { type: 'duplicator' } | { type: 'engrave', bagIndex }
  globalRelics: [],
  completedBranchesThisRun: new Set(),
  consolationClaimedWave: -1,
  altarTiles: {}, // "r,c" -> 'nexus' | 'abyss' | 'bastion'
  grid: Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null)),
  bench: Array(BENCH_SIZE).fill(null),
  selectedCell: [2, 1],
  selectedBench: null,
  hoverPreview: null, // { r, c, def, rot } for live conduit preview during hover/dragover
  shop: [],
  shopFrozen: false,
  dragSource: null,
  battleEngine: null,
  battleFinishTimer: null,
  battleSpeed: 1,
  rafId: null,
  lastHudSnapshot: { zodiac: -1, logLen: -1, dpsKey: '' },
  // Task 002: Run 1 Progressive Unlock & 4-Step Guided Flow
  tutStep: 'done', // 'buy' | 'place' | 'rotate' | 'fight' | 'wave1_done' | 'done'
  tutAutoDeployedCell: null,
  tutUnlockHint: null, // { tag, text }
  tutAnnounced: new Set(),
  cellDeltas: {}, // "r,c" -> "+75血" temporary pop on rotate
  // Task 004: Local-only Run Telemetry Export (Zero backend, zero PII)
  runStartTime: Date.now(),
  usedSpaceThisRun: false,
  tutorialSkippedThisRun: false,
};

// Task 008b: Mid-Run Auto-Save / Resume & Default Battle Speed Preference
function loadGamePrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}'); }
  catch { return {}; }
}
function saveGamePrefs(patch) {
  try {
    const cur = loadGamePrefs();
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {}
}
function saveActiveRun() {
  if (!state.runStarted) return;
  try {
    const payload = {
      v: 1,
      avatarId: state.avatarId,
      waveIndex: state.waveIndex,
      hp: state.hp,
      maxHp: state.maxHp,
      gold: state.gold,
      winStreak: state.winStreak,
      corruption: state.corruption,
      altarLevel: state.altarLevel,
      upgradeDiscount: state.upgradeDiscount,
      unlockedRealms: [...state.unlockedRealms],
      currentRealm: state.currentRealm,
      banishedIds: [...state.banishedIds],
      banishLeft: state.banishLeft,
      duplicators: state.duplicators,
      engraveBag: state.engraveBag,
      globalRelics: state.globalRelics,
      completedBranchesThisRun: [...state.completedBranchesThisRun],
      consolationClaimedWave: state.consolationClaimedWave,
      altarTiles: state.altarTiles,
      grid: state.grid,
      bench: state.bench,
      selectedCell: state.selectedCell,
      selectedBench: state.selectedBench,
      shop: state.shop,
      shopFrozen: state.shopFrozen,
      tutStep: state.tutStep,
      tutAnnounced: [...state.tutAnnounced],
      runStartTime: state.runStartTime,
      usedSpaceThisRun: state.usedSpaceThisRun,
      tutorialSkippedThisRun: state.tutorialSkippedThisRun,
    };
    localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(payload));
  } catch {}
}
function clearActiveRunSave() {
  try { localStorage.removeItem(RUN_SAVE_KEY); } catch {}
}
function tryRestoreActiveRun() {
  try {
    const raw = localStorage.getItem(RUN_SAVE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || !Array.isArray(d.grid) || d.grid.length !== GRID_SIZE || d.hp <= 0) return false;
    state.runStarted = true;
    state.avatarId = d.avatarId || 'prometheus';
    state.waveIndex = Math.max(0, Math.min((DATA.waves.length || 4) - 1, Number(d.waveIndex) || 0));
    state.hp = d.hp;
    state.maxHp = d.maxHp || 50;
    state.gold = d.gold ?? 16;
    state.winStreak = d.winStreak || 0;
    state.corruption = d.corruption ?? 18;
    state.altarLevel = d.altarLevel || 1;
    state.upgradeDiscount = d.upgradeDiscount || 0;
    state.unlockedRealms = new Set(Array.isArray(d.unlockedRealms) ? d.unlockedRealms : ['greek']);
    state.currentRealm = d.currentRealm || 'greek';
    state.banishedIds = new Set(Array.isArray(d.banishedIds) ? d.banishedIds : []);
    state.banishLeft = d.banishLeft ?? 3;
    state.duplicators = d.duplicators ?? 1;
    state.engraveBag = Array.isArray(d.engraveBag) ? d.engraveBag : [];
    state.globalRelics = Array.isArray(d.globalRelics) ? d.globalRelics : [];
    state.completedBranchesThisRun = new Set(Array.isArray(d.completedBranchesThisRun) ? d.completedBranchesThisRun : []);
    state.consolationClaimedWave = d.consolationClaimedWave ?? -1;
    state.altarTiles = d.altarTiles || generateAltarTerrain();
    state.grid = d.grid;
    state.bench = Array.isArray(d.bench) && d.bench.length === BENCH_SIZE ? d.bench : Array(BENCH_SIZE).fill(null);
    state.selectedCell = d.selectedCell || null;
    state.selectedBench = d.selectedBench ?? null;
    state.shop = Array.isArray(d.shop) ? d.shop : [];
    state.shopFrozen = !!d.shopFrozen;
    state.tutStep = isTutRunActive() ? (d.tutStep || 'buy') : 'done';
    state.tutAnnounced = new Set(Array.isArray(d.tutAnnounced) ? d.tutAnnounced : []);
    state.runStartTime = d.runStartTime || Date.now();
    state.usedSpaceThisRun = !!d.usedSpaceThisRun;
    state.tutorialSkippedThisRun = !!d.tutorialSkippedThisRun;
    state.targeting = null;
    renderAll();
    return true;
  } catch {
    return false;
  }
}

function isPlaytestMode() {
  try {
    return IS_PLAYTEST_BUILD || new URLSearchParams(window.location.search).get('playtest') === '1';
  } catch {
    return IS_PLAYTEST_BUILD;
  }
}
function getFeedbackFormUrl() {
  const url = String(FEEDBACK_FORM_URL || '').trim();
  return /^https?:\/\//i.test(url) ? url : '';
}
function openFeedbackForm() {
  const url = getFeedbackFormUrl();
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}
function buildRunExportData(outcome) {
  const lineup = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const s = state.grid[r][c];
      if (!s) continue;
      const def = DATA.unitsById[s.unitId];
      lineup.push({ id: s.unitId, name: def?.name || s.unitId, star: s.star, pos: [r, c], rot: s.rot || 0 });
    }
  }
  return {
    version: GAME_VERSION_TAG,
    playtestBuild: isPlaytestMode(),
    avatar: state.avatarId,
    waveReached: Math.min(DATA.waves.length || 4, state.waveIndex + 1),
    outcome,
    durationSec: Math.max(1, Math.round((Date.now() - state.runStartTime) / 1000)),
    usedSpace: !!state.usedSpaceThisRun,
    tutorialSkipped: !!state.tutorialSkippedThisRun,
    corruption: state.corruption,
    altarLevel: state.altarLevel,
    finalLineup: lineup,
  };
}
async function copyRunExportJson(outcome, btnEl = null) {
  const jsonText = JSON.stringify(buildRunExportData(outcome), null, 2);
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(jsonText);
      copied = true;
    }
  } catch {}
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = jsonText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {}
  }
  if (copied) {
    if (btnEl) btnEl.textContent = '✓ 已複製本局數據 (JSON)';
    showToast('★ 已複製本局數據 JSON 到剪貼簿（不含個人資料）！', true);
  } else {
    showToast('無法存取剪貼簿，請手動允許瀏覽器剪貼簿權限。');
  }
}

let cellDeltaTimer = null;

function isTutorialCompleted() {
  try { return localStorage.getItem(TUT_STORAGE_KEY) === '1'; }
  catch { return false; }
}
function isTutRunActive() {
  return !isTutorialCompleted();
}
function tutAllows(feature) {
  if (!isTutRunActive()) return true;
  const w = state.waveIndex; // 0 = Wave 1, 1 = Wave 2, 2 = Wave 3, 3 = Wave 4 Boss
  if (feature === 'corr' || feature === 'interest' || feature === 'engrave_bag') return w >= 1;
  if (feature === 'banish' || feature === 'freeze' || feature === 'fate' || feature === 'side_rift') return w >= 2;
  if (feature === 'duplicator') return w >= 2 || state.duplicators > 1;
  return true;
}
function markTutorialCompleted(announce = false, skipped = false) {
  try { localStorage.setItem(TUT_STORAGE_KEY, '1'); } catch {}
  if (skipped) state.tutorialSkippedThisRun = true;
  state.tutStep = 'done';
  state.tutUnlockHint = null;
  state.tutAutoDeployedCell = null;
  if (announce) showToast('★ 全部系統已解鎖，下一局自由構築！', true);
  renderAll();
}
function resetTutorialState() {
  try { localStorage.removeItem(TUT_STORAGE_KEY); } catch {}
  state.tutStep = 'buy';
  state.tutAutoDeployedCell = null;
  state.tutUnlockHint = null;
  state.tutAnnounced = new Set();
}
function triggerUnlockHintOnce(key, tag, text) {
  if (!isTutRunActive() || state.tutAnnounced.has(key)) return;
  state.tutAnnounced.add(key);
  state.tutUnlockHint = { tag, text };
  renderTutGuideBar();
}
function onEnterWavePrep() {
  if (!isTutRunActive()) return;
  if (state.waveIndex === 1) {
    triggerUnlockHintOnce('corr', '深淵侵蝕解鎖', '侵蝕低＝清明護盾流，侵蝕高＝狂化玻璃大砲，你可以點上方淨化／獻祭主動調節。');
  } else if (state.waveIndex >= 2) {
    triggerUnlockHintOnce('banish', '控池工具解鎖', '商店右上「封」可封印不玩的單位；「凍結」可鎖住本輪商店留到下回合。');
  }
}

const stageEl = document.getElementById('gameStage');
const tooltipEl = document.getElementById('tooltip');
const toastEl = document.getElementById('toastBanner');
const renderer = new BattleCanvasRenderer(document.getElementById('battleCanvas'));

let toastTimer = null;
function showToast(msg, ok = false) {
  toastEl.textContent = msg;
  toastEl.className = `toast-banner show ${ok ? 'ok' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function loadQuestProgress() {
  try { return JSON.parse(localStorage.getItem(QUEST_STORAGE_KEY) || '{}'); }
  catch { return {}; }
}
function advanceQuestProgress(branchId) {
  const prog = loadQuestProgress();
  const next = Math.min(3, (prog[branchId] || 0) + 1);
  prog[branchId] = next;
  try { localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(prog)); } catch {}
  return next;
}
function countCompletedPacts() {
  const prog = loadQuestProgress();
  return Object.values(prog).filter(v => v >= 3).length;
}

function fitStageToWindow() {
  const scale = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  stageEl.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStageToWindow);
fitStageToWindow();

function showTooltip(html, evt) {
  tooltipEl.innerHTML = html;
  tooltipEl.style.display = 'block';
  const rect = stageEl.getBoundingClientRect();
  const scale = rect.width / 1600;
  let x = (evt.clientX - rect.left) / scale + 16;
  let y = (evt.clientY - rect.top) / scale + 16;
  if (x + 300 > 1580) x -= 320;
  if (y + 170 > 880) y -= 170;
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}
function hideTooltip() { tooltipEl.style.display = 'none'; }

function renderDirCompassHtml(dirs = [], isRelic = false, large = false) {
  const has = (d) => dirs.includes(d);
  const cls = (d) => `dc-cell ${has(d) ? `on ${isRelic ? 'relic' : ''}` : ''}`;
  return `
    <div class="dir-compass ${large ? 'lg' : ''}" title="空間導流方向：${dirs.map(d => DIR_LABELS[d]).join(' ')}">
      <div class="dc-cell"></div>
      <div class="${cls('up')}">${has('up') ? '▲' : '·'}</div>
      <div class="dc-cell"></div>
      <div class="${cls('left')}">${has('left') ? '◀' : '·'}</div>
      <div class="dc-cell center"></div>
      <div class="${cls('right')}">${has('right') ? '▶' : '·'}</div>
      <div class="dc-cell"></div>
      <div class="${cls('down')}">${has('down') ? '▼' : '·'}</div>
      <div class="dc-cell"></div>
    </div>
  `;
}

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function loadData() {
  const [units, domains, fates, zodiacs, waves, spoils, sideBranches, altarLevels] = await Promise.all([
    fetch('./data/units.json').then(r => r.json()),
    fetch('./data/domains.json').then(r => r.json()),
    fetch('./data/fates.json').then(r => r.json()),
    fetch('./data/zodiacs.json').then(r => r.json()),
    fetch('./data/waves.json').then(r => r.json()),
    fetch('./data/spoils.json').then(r => r.json()),
    fetch('./data/sideBranches.json').then(r => r.json()),
    fetch('./data/altarLevels.json').then(r => r.json()),
  ]);
  configureAltarLevels(altarLevels);
  DATA = {
    units,
    unitsById: Object.fromEntries(units.map(u => [u.id, u])),
    domains, fates, zodiacs, waves, spoils, sideBranches,
  };
}

function stopBattle() {
  if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = null; }
  if (state.battleFinishTimer) { clearTimeout(state.battleFinishTimer); state.battleFinishTimer = null; }
  state.battleEngine = null;
  battleTutState = null;
  setBattleTutPill('');
  renderer.reset();
  document.getElementById('battleOverlay').classList.remove('show');
}

function generateAltarTerrain() {
  const candidates = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 2], [3, 3]];
  const picks = fisherYatesShuffle(candidates).slice(0, 3);
  return {
    [`${picks[0][0]},${picks[0][1]}`]: 'nexus',
    [`${picks[1][0]},${picks[1][1]}`]: 'abyss',
    [`${picks[2][0]},${picks[2][1]}`]: 'bastion',
  };
}

function getUpgradeCost() {
  const cfg = getAltarConfig(state.altarLevel);
  if (cfg.upgradeCost === 0) return 0;
  return Math.max(2, cfg.upgradeCost - state.upgradeDiscount);
}

function getInterestPreview() {
  return Math.min(6, Math.floor(state.gold / 10) * 2);
}

function getCurrentBoardState() {
  const pacts = countCompletedPacts();
  const pactRelic = pacts > 0 ? [{ id: 'pact_bonus', name: '跨局星使秘契', statMods: [{ stat: 'teamCrit', value: pacts * 0.05 }] }] : [];
  return computeBoardState(state.grid, {
    unitsById: DATA.unitsById,
    domainsDef: DATA.domains,
    fatesDef: DATA.fates,
    corruption: state.corruption,
    globalRelics: [...state.globalRelics, ...pactRelic],
    altarTiles: state.altarTiles,
  });
}

function initNewRun(avatarId = state.avatarId) {
  stopBattle();
  const av = AVATARS.find(a => a.id === avatarId) || AVATARS[0];
  state.avatarId = av.id;
  state.waveIndex = 0;
  state.hp = 50;
  state.maxHp = 50;
  state.gold = 16;
  state.winStreak = 0;
  state.corruption = av.startCorr;
  state.altarLevel = 1;
  state.upgradeDiscount = 0;
  state.unlockedRealms = new Set(['greek']);
  state.currentRealm = 'greek';
  state.banishedIds = new Set();
  state.banishLeft = 3;
  state.duplicators = 1;
  state.engraveBag = [];
  state.targeting = null;
  state.globalRelics = [];
  state.completedBranchesThisRun = new Set();
  state.consolationClaimedWave = -1;
  state.shopFrozen = false;
  state.hoverPreview = null;
  state.altarTiles = generateAltarTerrain();
  state.grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  state.bench = Array(BENCH_SIZE).fill(null);
  state.selectedBench = null;

  // Protagonist Herald + 2 T1/T2 Greek allies (No free T5 Zeus!)
  state.grid[2][1] = { unitId: av.starter[0], star: 1, rot: 0, engravings: [] };
  state.grid[1][2] = { unitId: av.starter[1], star: 1, rot: 0, engravings: [] };
  state.grid[2][2] = { unitId: av.starter[2], star: 1, rot: 0, engravings: [] };
  state.selectedCell = [2, 1];
  state.tutStep = isTutRunActive() ? 'buy' : 'done';
  state.tutAutoDeployedCell = null;
  state.tutUnlockHint = null;
  state.tutAnnounced = new Set();
  state.cellDeltas = {};
  state.runStartTime = Date.now();
  state.usedSpaceThisRun = false;
  state.tutorialSkippedThisRun = false;

  rollShop(true);
  renderAll();
}

function rebuildRealmsForWave(waveIdx, announce = true) {
  const prevNorse = state.unlockedRealms.has('norse');
  const prevEgypt = state.unlockedRealms.has('egypt');
  const realms = new Set(['greek']);
  let cur = 'greek';
  if (waveIdx >= 1) { realms.add('norse'); cur = 'norse'; }
  if (waveIdx >= 2) { realms.add('egypt'); cur = 'egypt'; }
  state.unlockedRealms = realms;
  state.currentRealm = cur;

  if (announce && waveIdx === 1 && !prevNorse) {
    state.banishLeft += 2;
    return 'Act II 阿斯加德解封！北歐神明加入商店（格 1 必出高星援軍）、封印 +2，紫色【縛狼鎖裂隙】已開啟！';
  }
  if (announce && waveIdx === 2 && !prevEgypt) {
    state.banishLeft += 2;
    return 'Act III 杜阿特解封！埃及九柱神與王名圈刻印加入商店、封印 +2，金色【杜阿特審判】支線已開啟！';
  }
  if (announce && waveIdx === 3) {
    return '宿命終戰開啟！沉沒拉萊耶浮出海面——克蘇魯正在甦醒，切記留好 [SPACE] 打斷牠的【夢境坍縮】！';
  }
  return '';
}

function showActTransition(title, desc, portraitId, color) {
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  card.innerHTML = `
    <div style="display:flex;gap:20px;align-items:center;text-align:left;">
      <img src="${getPortraitUrl(portraitId)}" style="width:160px;height:160px;border-radius:14px;border:4px solid ${color};object-fit:cover;flex-shrink:0;" />
      <div style="flex:1;">
        <div style="font-size:12px;font-weight:900;color:${color};letter-spacing:2px;">神域推進 · REALM UNLOCKED</div>
        <h2 style="color:#FFD43B;margin:6px 0;font-size:26px;">${title}</h2>
        <p style="color:#FFF5EA;font-size:13.5px;line-height:1.6;">${desc}</p>
        <button class="btn-chunky" id="btnActOk" style="background:${color};color:#140B0C;padding:9px 26px;font-size:15px;">踏入新神域</button>
      </div>
    </div>
  `;
  modal.classList.add('show');
  document.getElementById('btnActOk').onclick = () => modal.classList.remove('show');
}

function getOwnedCounts() {
  const counts = {};
  const add = (slot) => {
    if (!slot) return;
    if (!counts[slot.unitId]) counts[slot.unitId] = { 1: 0, 2: 0, 3: 0 };
    counts[slot.unitId][slot.star] = (counts[slot.unitId][slot.star] || 0) + 1;
  };
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++) add(state.grid[r][c]);
  for (const b of state.bench) add(b);
  return counts;
}

function getMaxedUnitIds() {
  const owned = getOwnedCounts();
  const s = new Set();
  for (const [id, rec] of Object.entries(owned)) {
    if (rec[3] >= 1) s.add(id);
  }
  return s;
}

function rollShop(free = false) {
  if (!free) {
    if (state.gold < 2) { sfx.playReject(); showToast('神幣不足！刷新需要 2G'); return; }
    state.gold -= 2;
    sfx.playCoin();
  }
  const board = getCurrentBoardState();
  const topDomains = board.activeDomains.slice(0, 2).map(d => d.id);
  state.shop = rollStructuredShop({
    allUnits: DATA.units,
    unlockedRealms: state.unlockedRealms,
    currentRealm: state.currentRealm,
    banishedIds: state.banishedIds,
    maxedUnitIds: getMaxedUnitIds(),
    altarLevel: state.altarLevel,
    topDomains,
    ownedCounts: getOwnedCounts(),
    waveIndex: state.waveIndex,
  });
  renderAll();
}

function upgradeAltar() {
  if (state.altarLevel >= 5) return;
  const cost = getUpgradeCost();
  if (state.gold < cost) {
    sfx.playReject();
    showToast(`神幣不足！升級祭壇需要 ${cost}G（每勝一場減價 2G）`);
    return;
  }
  state.gold -= cost;
  state.altarLevel++;
  state.upgradeDiscount = 0;
  sfx.playMerge();
  const cfg = getAltarConfig(state.altarLevel);
  showToast(`★ 星界祭壇覺醒 Lv.${state.altarLevel}！部署上限 ${cfg.deployCap} · 解鎖 ${cfg.tileCount} 格！`, true);
  if (!state.shopFrozen) rollShop(true);
  else renderAll();
}

function adjustCorruption(delta) {
  if (!tutAllows('corr')) { sfx.playReject(); showToast('深淵之血沉睡中（Wave 2 解鎖侵蝕調律）'); return; }
  if (state.gold < 3) { sfx.playReject(); showToast('神幣不足！調整侵蝕需要 3G'); return; }
  const next = Math.max(0, Math.min(100, state.corruption + delta));
  if (next === state.corruption) { sfx.playReject(); showToast('侵蝕度已達極限'); return; }
  state.gold -= 3;
  state.corruption = next;
  sfx.playDrop();
  showToast(delta > 0 ? `獻祭深淵！侵蝕升至 ${state.corruption}%` : `聖泉淨化！侵蝕降至 ${state.corruption}%`, true);
  renderAll();
}

function banishShopSlot(idx, evt) {
  evt.stopPropagation();
  if (!tutAllows('banish')) return;
  if (state.banishLeft <= 0) { sfx.playReject(); showToast('本局封印驅逐次數已用完'); return; }
  const item = state.shop[idx];
  if (!item || item.sold || item.banished) return;
  const def = DATA.unitsById[item.unitId];
  state.banishedIds.add(def.id);
  state.banishLeft--;
  item.banished = true; // Does NOT grant a free reroll (prevents Banish-as-free-roll exploit!)
  sfx.playDrop();
  showToast(`已封印驅逐【${def.name}】！本局不再出現於商店`, true);
  hideTooltip();
  renderAll();
}

function countPlaced() {
  let n = 0;
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      if (state.grid[r][c]) n++;
  return n;
}

function findEmptyUnlockedCell() {
  for (let r = 1; r <= 3; r++)
    for (let c = 1; c <= 3; c++)
      if (!isCellLocked(r, c, state.altarLevel) && !state.grid[r][c]) return [r, c];
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      if (!isCellLocked(r, c, state.altarLevel) && !state.grid[r][c]) return [r, c];
  return null;
}

function tryAutoMerge(unitId) {
  for (let star = 1; star <= 2; star++) {
    const matches = [];
    for (let r = 0; r < GRID_SIZE; r++)
      for (let c = 0; c < GRID_SIZE; c++)
        if (state.grid[r][c]?.unitId === unitId && state.grid[r][c]?.star === star) matches.push({ type: 'grid', r, c });
    for (let i = 0; i < state.bench.length; i++)
      if (state.bench[i]?.unitId === unitId && state.bench[i]?.star === star) matches.push({ type: 'bench', i });

    if (matches.length >= 3) {
      const keep = matches[0];
      const mergedEngravings = [];
      let keepRot = 0;
      for (let k = 0; k < 3; k++) {
        const m = matches[k];
        const s = m.type === 'grid' ? state.grid[m.r][m.c] : state.bench[m.i];
        if (k === 0) keepRot = s?.rot || 0;
        if (s?.engravings) mergedEngravings.push(...s.engravings);
      }
      if (keep.type === 'grid') {
        state.grid[keep.r][keep.c] = { unitId, star: star + 1, rot: keepRot, engravings: mergedEngravings };
        state.selectedCell = [keep.r, keep.c]; state.selectedBench = null;
      } else {
        state.bench[keep.i] = { unitId, star: star + 1, rot: keepRot, engravings: mergedEngravings };
        state.selectedBench = keep.i; state.selectedCell = null;
      }
      for (let k = 1; k <= 2; k++) {
        const m = matches[k];
        if (m.type === 'grid') state.grid[m.r][m.c] = null;
        else state.bench[m.i] = null;
      }
      sfx.playMerge();
      showToast(`★ 三合一自動升星！${DATA.unitsById[unitId].name} 晉升 ${'★'.repeat(star + 1)}`, true);
      tryAutoMerge(unitId);
      return true;
    }
  }
  return false;
}

// Atomic direct merge when board+bench are full (NEVER exceeds deployCap!)
function atomicDirectMerge(unitId, incomingStar, incomingObj) {
  const matches = [];
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      if (state.grid[r][c]?.unitId === unitId && state.grid[r][c]?.star === incomingStar) matches.push({ type: 'grid', r, c });
  for (let i = 0; i < state.bench.length; i++)
    if (state.bench[i]?.unitId === unitId && state.bench[i]?.star === incomingStar) matches.push({ type: 'bench', i });

  if (matches.length < 2) return false;
  const keep = matches[0];
  const second = matches[1];
  const s1 = keep.type === 'grid' ? state.grid[keep.r][keep.c] : state.bench[keep.i];
  const s2 = second.type === 'grid' ? state.grid[second.r][second.c] : state.bench[second.i];
  const mergedEng = [...(s1.engravings || []), ...(s2.engravings || []), ...(incomingObj.engravings || [])];
  const upgraded = { unitId, star: incomingStar + 1, rot: s1.rot || 0, engravings: mergedEng };

  if (keep.type === 'grid') {
    state.grid[keep.r][keep.c] = upgraded;
    state.selectedCell = [keep.r, keep.c]; state.selectedBench = null;
  } else {
    state.bench[keep.i] = upgraded;
    state.selectedBench = keep.i; state.selectedCell = null;
  }
  if (second.type === 'grid') state.grid[second.r][second.c] = null;
  else state.bench[second.i] = null;

  sfx.playMerge();
  showToast(`★ 滿席直合升星！${DATA.unitsById[unitId].name} 晉升 ${'★'.repeat(incomingStar + 1)}`, true);
  tryAutoMerge(unitId);
  return true;
}

function getShopPrice(item, def) {
  if (item.star >= 2) {
    const mult = item.isFrontierDiscount ? 1.9 : 2.3;
    return Math.round(def.cost * mult);
  }
  return def.cost;
}

function getSellRefund(slot, def) {
  if (slot.star === 3) return Math.round(def.cost * 4.0);
  if (slot.star === 2) return Math.floor(def.cost * 1.8);
  return Math.max(2, def.cost - 1);
}

function handleTargetingClick(targetSlot) {
  if (!state.targeting || !targetSlot) return false;
  const def = DATA.unitsById[targetSlot.unitId];

  if (state.targeting.type === 'duplicator') {
    if (state.duplicators <= 0) { state.targeting = null; return false; }
    if (targetSlot.star >= 3) { sfx.playReject(); showToast('該單位已達最高 ★★★ 滿星！'); return false; }

    // Strict Anti-Exploit Duplicator: ALWAYS spawns a 1★ copy!
    const owned = getOwnedCounts()[def.id] || { 1: 0, 2: 0 };
    const canInstantMerge = owned[1] >= 2;
    const deployCap = getAltarConfig(state.altarLevel).deployCap;
    const emptyCell = countPlaced() < deployCap ? findEmptyUnlockedCell() : null;
    const freeBenchIdx = state.bench.findIndex(b => !b);

    if (!emptyCell && freeBenchIdx === -1 && !canInstantMerge) {
      sfx.playReject();
      showToast('祭壇與備戰席皆滿！請先清出 1 格備戰席再複製。');
      return false;
    }

    state.duplicators--;
    state.targeting = null;
    const copyObj = { unitId: def.id, star: 1, rot: 0, engravings: [] };

    if (canInstantMerge && !emptyCell && freeBenchIdx === -1) {
      atomicDirectMerge(def.id, 1, copyObj);
    } else if (emptyCell) {
      state.grid[emptyCell[0]][emptyCell[1]] = copyObj;
      tryAutoMerge(def.id);
    } else {
      state.bench[freeBenchIdx] = copyObj;
      tryAutoMerge(def.id);
    }
    sfx.playMerge();
    showToast(`★ 星界複製器生效！已產出 1★【${def.name}】`, true);
    renderAll();
    return true;
  }

  if (state.targeting.type === 'engrave') {
    if (def.isRelicTile) {
      sfx.playReject();
      showToast('神器祭壇格（0攻）無法裝備刻印！請點選戰鬥神明。');
      return false;
    }
    const idx = state.targeting.bagIndex;
    const spoil = state.engraveBag[idx];
    if (!spoil) { state.targeting = null; return false; }
    state.engraveBag.splice(idx, 1);
    state.targeting = null;
    if (!targetSlot.engravings) targetSlot.engravings = [];
    targetSlot.engravings.push(spoil);
    sfx.playMerge();
    showToast(`✦ 已為【${def.name}】裝備【${spoil.name}】！`, true);
    renderAll();
    return true;
  }
  return false;
}

function buyShopSlot(idx) {
  const item = state.shop[idx];
  if (!item || item.sold || item.banished) return;
  const def = DATA.unitsById[item.unitId];
  const price = getShopPrice(item, def);
  if (state.gold < price) {
    sfx.playReject();
    showToast(`神幣不足！需要 ${price}G（目前 ${state.gold}G）`);
    return;
  }

  const owned = getOwnedCounts()[def.id] || { 1: 0, 2: 0 };
  const canDirectMerge = item.star <= 2 && (owned[item.star] || 0) >= 2;
  const deployCap = getAltarConfig(state.altarLevel).deployCap;
  const altarFull = countPlaced() >= deployCap;
  const emptyCell = !altarFull ? findEmptyUnlockedCell() : null;
  const freeBenchIdx = state.bench.findIndex(b => !b);

  if (!emptyCell && freeBenchIdx === -1 && !canDirectMerge) {
    sfx.playReject();
    showToast(`祭壇 (${deployCap}/${deployCap}) 與備戰席 (${BENCH_SIZE}/${BENCH_SIZE}) 皆已滿！請升級祭壇或出售單位。`);
    return;
  }

  state.gold -= price;
  item.sold = true;
  sfx.playCoin();

  const newObj = { unitId: def.id, star: item.star || 1, rot: 0, engravings: [] };

  let placedOnAltar = null;
  if (canDirectMerge && !emptyCell && freeBenchIdx === -1) {
    // Strictly atomic merge — never overflows deployCap!
    atomicDirectMerge(def.id, newObj.star, newObj);
    placedOnAltar = state.selectedCell;
  } else if (emptyCell) {
    state.grid[emptyCell[0]][emptyCell[1]] = newObj;
    state.selectedCell = emptyCell; state.selectedBench = null;
    placedOnAltar = emptyCell;
    if (!tryAutoMerge(def.id)) {
      showToast(`✦ ${def.name} 已自動部署於祭壇！`, true);
    } else {
      placedOnAltar = state.selectedCell;
    }
  } else if (freeBenchIdx !== -1) {
    state.bench[freeBenchIdx] = newObj;
    state.selectedBench = freeBenchIdx; state.selectedCell = null;
    if (!tryAutoMerge(def.id)) {
      showToast(`祭壇已達上限 (${deployCap}/${deployCap})，${def.name} 已放入備戰席！`, true);
    } else {
      placedOnAltar = state.selectedCell;
    }
  } else {
    atomicDirectMerge(def.id, newObj.star, newObj);
    placedOnAltar = state.selectedCell;
  }

  if (isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy') {
    state.tutAutoDeployedCell = placedOnAltar ? [...placedOnAltar] : null;
    state.tutStep = 'place';
  }

  hideTooltip();
  renderAll();
}

function rotateSelected() {
  if (!state.selectedCell) { sfx.playReject(); showToast('請先點選祭壇上的單位再按 [R] 旋轉導流！'); return; }
  const [r, c] = state.selectedCell;
  const slot = state.grid[r]?.[c];
  if (!slot) return;

  const beforeBoard = getCurrentBoardState();
  const beforeMap = new Map(beforeBoard.computedUnits.map(u => [`${u.r},${u.c}`, u]));

  slot.rot = ((slot.rot || 0) + 1) % 4;
  sfx.playRotate();

  const afterBoard = getCurrentBoardState();
  const linksNow = afterBoard.links.length;
  if (linksNow > 0) sfx.playConnect(linksNow);

  // Instant visual stat-delta feedback for buffed allies!
  const newDeltas = {};
  const deltaSummary = [];
  for (const au of afterBoard.computedUnits) {
    const key = `${au.r},${au.c}`;
    const bu = beforeMap.get(key);
    if (!bu) continue;
    const dAtk = au.atk - bu.atk;
    const dHp = au.maxHp - bu.maxHp;
    const dShd = au.shield - bu.shield;
    const dSpd = +(au.atkSpeed - bu.atkSpeed).toFixed(2);
    const dBuffs = (au.breakdown?.conduitSources?.length || 0) - (bu.breakdown?.conduitSources?.length || 0);
    const parts = [];
    if (dAtk > 0) parts.push(`攻+${dAtk}`);
    if (dHp > 0) parts.push(`血+${dHp}`);
    if (dShd > 0) parts.push(`盾+${dShd}`);
    if (dSpd > 0.01) parts.push(`速+${dSpd}`);
    if (parts.length > 0) {
      newDeltas[key] = parts.join(' ');
      deltaSummary.push(`【${au.def.name}】${parts.join('、')}`);
    } else if (dBuffs > 0) {
      newDeltas[key] = '+導流增幅!';
      deltaSummary.push(`【${au.def.name}】獲得導流增幅`);
    }
  }
  state.cellDeltas = newDeltas;
  clearTimeout(cellDeltaTimer);
  if (Object.keys(newDeltas).length > 0) {
    cellDeltaTimer = setTimeout(() => { state.cellDeltas = {}; renderAll(); }, 2500);
    showToast(`★ 導流生效！${deltaSummary.join(' ｜ ')}`, true);
  } else if (isTutRunActive() && state.waveIndex === 0) {
    const def = DATA.unitsById[slot.unitId];
    showToast(`已旋轉導流：${formatConduitDesc(def, slot.rot)}（對準隊友即觸發增幅！）`, true);
  }

  if (isTutRunActive() && state.waveIndex === 0 && (state.tutStep === 'rotate' || state.tutStep === 'place')) {
    state.tutStep = 'fight';
  }
  renderAll();
}

function sellSelected() {
  const refundEngravings = (slot) => {
    if (slot.engravings?.length > 0) {
      state.engraveBag.push(...slot.engravings);
      return `（已退還 ${slot.engravings.length} 件刻印至背包！）`;
    }
    return '';
  };

  if (state.selectedBench !== null && state.bench[state.selectedBench]) {
    const slot = state.bench[state.selectedBench];
    const def = DATA.unitsById[slot.unitId];
    const refund = getSellRefund(slot, def);
    const engNote = refundEngravings(slot);
    state.gold += refund;
    state.bench[state.selectedBench] = null;
    state.selectedBench = null;
    sfx.playCoin();
    showToast(`已出售備戰席 ${def.name} (+${refund}G)${engNote}`, true);
    renderAll();
    return;
  }
  if (!state.selectedCell) return;
  const [r, c] = state.selectedCell;
  const slot = state.grid[r][c];
  if (!slot) return;
  const def = DATA.unitsById[slot.unitId];
  const refund = getSellRefund(slot, def);
  const engNote = refundEngravings(slot);
  state.gold += refund;
  state.grid[r][c] = null;
  state.selectedCell = null;
  sfx.playCoin();
  showToast(`已出售 ${def.name} (+${refund}G)${engNote}`, true);
  renderAll();
}

function moveOrSwap(r1, c1, r2, c2) {
  if (isCellLocked(r2, c2, state.altarLevel) || (r1 === r2 && c1 === c2)) return;
  const prevLinks = getCurrentBoardState().links.length;
  const tmp = state.grid[r2][c2];
  state.grid[r2][c2] = state.grid[r1][c1];
  state.grid[r1][c1] = tmp;
  state.selectedCell = [r2, c2]; state.selectedBench = null;
  state.hoverPreview = null;
  const nextLinks = getCurrentBoardState().links.length;
  if (nextLinks > prevLinks) sfx.playConnect(nextLinks);
  else sfx.playDrop();
  if (isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'place') {
    state.tutStep = 'rotate';
  }
  renderAll();
}

function moveBenchToGrid(bi, r, c) {
  if (isCellLocked(r, c, state.altarLevel) || !state.bench[bi]) return;
  const target = state.grid[r][c];
  const cap = getAltarConfig(state.altarLevel).deployCap;
  if (!target && countPlaced() >= cap) {
    sfx.playReject();
    showToast(`祭壇部署上限為 ${cap} 隻！請拖曳至場上單位互換，或升級祭壇。`);
    return;
  }
  const prevLinks = getCurrentBoardState().links.length;
  state.grid[r][c] = state.bench[bi];
  state.bench[bi] = target;
  state.selectedCell = [r, c]; state.selectedBench = null;
  state.hoverPreview = null;
  const nextLinks = getCurrentBoardState().links.length;
  if (nextLinks > prevLinks) sfx.playConnect(nextLinks);
  else sfx.playDrop();
  if (isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'place') {
    state.tutStep = 'rotate';
  }
  renderAll();
}

function moveGridToBench(r, c, bi) {
  const src = state.grid[r]?.[c];
  if (!src) return;
  const target = state.bench[bi];
  state.bench[bi] = src;
  state.grid[r][c] = target;
  state.selectedBench = bi; state.selectedCell = null;
  state.hoverPreview = null;
  sfx.playDrop();
  renderAll();
}

function swapBenchSlots(bi1, bi2) {
  if (bi1 === bi2) return;
  const tmp = state.bench[bi2];
  state.bench[bi2] = state.bench[bi1];
  state.bench[bi1] = tmp;
  state.selectedBench = bi2; state.selectedCell = null;
  sfx.playDrop();
  renderAll();
}

function getSelectedTargetsMap() {
  const map = new Map();
  let sr, sc, def, rot;
  if (state.hoverPreview) {
    ({ r: sr, c: sc, def, rot } = state.hoverPreview);
  } else if (state.selectedCell) {
    [sr, sc] = state.selectedCell;
    const slot = state.grid[sr]?.[sc];
    if (!slot) return map;
    def = DATA.unitsById[slot.unitId];
    rot = slot.rot || 0;
  } else {
    return map;
  }
  for (const dir of getRotatedDirs(def.conduitDirs || [], rot)) {
    const [dr, dc] = DIR_OFFSETS[dir];
    const nr = sr + dr, nc = sc + dc;
    if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
      map.set(`${nr},${nc}`, { dir, isRelic: !!def.isRelicTile });
    }
  }
  return map;
}

function renderTutGuideBar() {
  const bar = document.getElementById('tutGuideBar');
  if (!bar) return;
  const modalOpen = document.getElementById('modalOverlay').classList.contains('show');
  const titleOpen = document.getElementById('titleScreen').classList.contains('show');
  if (!isTutRunActive() || modalOpen || titleOpen || state.battleEngine) {
    bar.classList.remove('show');
    return;
  }

  // Priority 1: Wave 1 4-step sequential guide
  if (state.waveIndex === 0 && ['buy', 'place', 'rotate', 'fight'].includes(state.tutStep)) {
    const stepMap = {
      buy:    { pill: '教學 1/4', text: '點選下方高亮的商店卡片，招募一位新神明！', nextLbl: null },
      place:  state.tutAutoDeployedCell
        ? { pill: '教學 2/4', text: '新神明已自動上陣於高亮格！可拖曳調整站位，或按「下一步」學旋轉。', nextLbl: '下一步 →' }
        : { pill: '教學 2/4', text: '點選備戰席高亮單位，再點祭壇空格上陣！', nextLbl: '下一步 →' },
      rotate: { pill: '教學 3/4', text: '按 [R]（或點右側「旋轉」）轉動導流箭頭指向隊友，即時查看數值增幅！', nextLbl: '知道了' },
      fight:  { pill: '教學 4/4', text: '陣型完成！按右下角【開啟激戰】（戰鬥中充能滿可按 [SPACE] 施放干預技）！', nextLbl: '知道了' },
    };
    const cfg = stepMap[state.tutStep];
    bar.innerHTML = `
      <span class="tut-step-pill">${cfg.pill}</span>
      <span class="tut-guide-text">${cfg.text}</span>
      ${cfg.nextLbl ? `<button class="tut-mini-btn primary" id="btnTutNext">${cfg.nextLbl}</button>` : ''}
      <button class="tut-mini-btn" id="btnTutSkip">跳過教學</button>
    `;
    bar.classList.add('show');
    const nxtBtn = document.getElementById('btnTutNext');
    if (nxtBtn) {
      nxtBtn.onclick = () => {
        if (state.tutStep === 'place') {
          state.tutStep = 'rotate';
          if (!state.selectedCell) {
            outer: for (let r = 0; r < GRID_SIZE; r++) {
              for (let c = 0; c < GRID_SIZE; c++) {
                if (state.grid[r][c]) { state.selectedCell = [r, c]; state.selectedBench = null; break outer; }
              }
            }
          }
        } else if (state.tutStep === 'rotate') {
          state.tutStep = 'fight';
        } else {
          state.tutStep = 'wave1_done';
        }
        renderAll();
      };
    }
    document.getElementById('btnTutSkip').onclick = () => markTutorialCompleted(true, true);
    return;
  }

  // Priority 2: Contextual 1-sentence unlock hint (Wave 2 / Wave 3)
  if (state.tutUnlockHint) {
    bar.innerHTML = `
      <span class="tut-step-pill" style="background:#38D9A9;">${state.tutUnlockHint.tag}</span>
      <span class="tut-guide-text">${state.tutUnlockHint.text}</span>
      <button class="tut-mini-btn primary" id="btnTutAck">知道了</button>
    `;
    bar.classList.add('show');
    document.getElementById('btnTutAck').onclick = () => {
      state.tutUnlockHint = null;
      renderTutGuideBar();
    };
    return;
  }

  bar.classList.remove('show');
}

// ============================================================================
// RENDER FULL HUD
// ============================================================================
function renderAll() {
  const boardState = getCurrentBoardState();
  const cfg = getAltarConfig(state.altarLevel);
  const curWave = DATA.waves[state.waveIndex] || DATA.waves[DATA.waves.length - 1];
  const av = AVATARS.find(a => a.id === state.avatarId) || AVATARS[0];
  const actKey = curWave.isBoss ? 'rlyeh' : (curWave.realm || 'greek');
  stageEl.dataset.act = actKey;
  const showCorr = tutAllows('corr');
  const showInterest = tutAllows('interest');
  const showBanish = tutAllows('banish');
  const showFreeze = tutAllows('freeze');
  const showDup = tutAllows('duplicator');
  const showFate = tutAllows('fate');
  const showRift = tutAllows('side_rift');

  document.getElementById('waveBadge').textContent = `Wave ${curWave.wave}/4 · ${curWave.title}`;
  document.getElementById('hpBadge').innerHTML = `${UI_ICONS.hp(14)} ${state.hp}/${state.maxHp}`;
  document.getElementById('goldBadge').innerHTML = showInterest
    ? `${UI_ICONS.coin(14)} ${state.gold}G (+${getInterestPreview()})`
    : `${UI_ICONS.coin(14)} ${state.gold}G`;
  document.getElementById('btnMap').innerHTML = `${UI_ICONS.map(13)} 星圖`;
  document.getElementById('btnCodex').innerHTML = `${UI_ICONS.codex(13)} 圖鑑`;
  document.getElementById('btnTitleMenu').innerHTML = `${UI_ICONS.home(13)}`;
  document.getElementById('btnAudio').innerHTML = sfx.muted ? UI_ICONS.soundOff(14) : UI_ICONS.soundOn(14);
  document.getElementById('btnSettings').innerHTML = UI_ICONS.gear(14);
  const sbBtn = document.getElementById('btnSandbox');
  sbBtn.style.display = isPlaytestMode() ? 'none' : 'inline-flex';
  sbBtn.textContent = 'DEV';

  const corrFill = document.getElementById('corrFill');
  const btnCorrDown = document.getElementById('btnCorrDown');
  const btnCorrUp = document.getElementById('btnCorrUp');
  btnCorrDown.disabled = !showCorr;
  btnCorrUp.disabled = !showCorr;
  if (!showCorr) {
    document.getElementById('corrText').textContent = '深淵之血沉睡中';
    corrFill.style.width = `${state.corruption}%`;
    corrFill.style.background = 'linear-gradient(90deg, #495057, #6C5A55)';
    document.getElementById('corrTuner').className = 'corr-tuner tut-locked';
  } else {
    const corrTag = state.corruption >= 70 ? '狂化!' : state.corruption > 30 ? '共鳴' : '清明';
    document.getElementById('corrText').textContent = `侵蝕 ${state.corruption}% · ${corrTag}`;
    corrFill.style.width = `${state.corruption}%`;
    corrFill.style.background = state.corruption >= 70
      ? 'linear-gradient(90deg, #7950F2, #20C997)'
      : state.corruption > 30
      ? 'linear-gradient(90deg, #339AF0, #9775FA)'
      : 'linear-gradient(90deg, #339AF0, #40C057)';
    document.getElementById('corrTuner').className = `corr-tuner ${state.corruption >= 70 ? 'madness' : ''}`;
  }

  // Realm Strip
  const realmsMeta = [['greek', '希臘'], ['norse', '北歐'], ['egypt', '埃及']];
  document.getElementById('realmStrip').innerHTML = realmsMeta.map(([k, lbl]) => {
    const on = state.unlockedRealms.has(k);
    return `<span class="realm-pill ${on ? `unlocked-${k}` : ''}" data-realm-tip="${k}" style="display:inline-flex;align-items:center;gap:3px;">${lbl}${on ? ' ✓' : UI_ICONS.lock(11)}</span>`;
  }).join('');
  document.querySelectorAll('[data-realm-tip]').forEach(el => {
    el.addEventListener('mousemove', (e) => {
      const k = el.dataset.realmTip;
      const on = state.unlockedRealms.has(k);
      const tipMap = {
        greek: 'Act I 起跑神域（奧林匹斯與冥界支線）',
        norse: '抵達 Wave 2 自動解封北歐神明、2★援軍與縛狼鎖支線',
        egypt: '抵達 Wave 3 自動解封埃及九柱神、王名圈與杜阿特支線',
      };
      showTooltip(`<div style="color:#FFD43B;font-weight:900;">${on ? '已解封神域' : '未踏足神域（暫不出現在商店）'}</div><div style="margin-top:4px;">${tipMap[k]}</div>`, e);
    });
    el.addEventListener('mouseleave', hideTooltip);
  });

  // Engraving Bag Pill + Duplicator Pill + Targeting Banner
  const bagBtn = document.getElementById('btnEngraveBag');
  if (tutAllows('engrave_bag') && state.engraveBag.length > 0) {
    bagBtn.style.display = 'inline-block';
    const armedEng = state.targeting?.type === 'engrave';
    bagBtn.textContent = armedEng ? '點選戰鬥神明裝備！' : `待裝刻印 ×${state.engraveBag.length}`;
    bagBtn.className = `btn-chunky pill-orange ${armedEng ? 'dup-armed' : ''}`;
  } else {
    bagBtn.style.display = 'none';
  }

  const dupBtn = document.getElementById('btnDuplicator');
  if (!showDup) {
    dupBtn.style.display = 'none';
  } else {
    dupBtn.style.display = 'inline-block';
    const armedDup = state.targeting?.type === 'duplicator';
    dupBtn.innerHTML = armedDup ? '點選單位複製 1★！' : `${UI_ICONS.dup(13)} ×${state.duplicators}`;
    dupBtn.className = `btn-chunky pill-teal ${armedDup ? 'dup-armed' : ''}`;
  }

  const tBanner = document.getElementById('targetingBanner');
  if (state.targeting?.type === 'duplicator') {
    tBanner.textContent = '★ 複製模式：點擊祭壇或備戰席上任一單位複製 1★ 分身（按 ESC 取消）';
    tBanner.classList.add('show');
  } else if (state.targeting?.type === 'engrave') {
    const sp = state.engraveBag[state.targeting.bagIndex];
    tBanner.textContent = `✦ 刻印模式：請點擊任一可戰鬥神明裝備【${sp?.name || ''}】（自動排除 0 攻神器格・ESC 取消）`;
    tBanner.classList.add('show');
  } else {
    tBanner.classList.remove('show');
  }

  // Side Branch Availability Indicator (Integrated cleanly into Map button!)
  const availBranches = DATA.sideBranches.filter(b => state.unlockedRealms.has(b.realm) && !state.completedBranchesThisRun.has(b.id));
  document.getElementById('btnMap').innerHTML = (showRift && availBranches.length > 0)
    ? `${UI_ICONS.map(13)} 星圖 · ${availBranches.length}裂隙`
    : `${UI_ICONS.map(13)} 星圖`;

  document.getElementById('altarCounter').textContent = `星界祭壇 Lv.${state.altarLevel} (${cfg.label}) · 部署 ${boardState.placedCount} / ${cfg.deployCap}`;
  document.getElementById('avatarTag').textContent = `化身：${av.name} [${av.snapName}]`;
  const banishEl = document.getElementById('banishBadge');
  banishEl.style.display = showBanish ? 'inline' : 'none';
  banishEl.textContent = `封印：${state.banishLeft}次`;
  document.getElementById('streakBadge').textContent = `連勝 ${state.winStreak}`;
  document.getElementById('nextEnemyPreview').textContent = `下戰：${curWave.title}`;

  // Upgrade Altar Button
  const upBtn = document.getElementById('btnUpgradeAltar');
  const upCost = getUpgradeCost();
  if (state.altarLevel >= 5) {
    upBtn.textContent = '★ 祭壇滿級 Lv.5';
    upBtn.style.opacity = '0.72';
  } else {
    upBtn.textContent = `升級 Lv.${state.altarLevel}→${state.altarLevel + 1} (${upCost}G) [U]`;
    upBtn.style.opacity = state.gold >= upCost ? '1' : '0.65';
  }

  // Left: Synergies + Global Relics + Mythic Fates
  const synList = document.getElementById('synergyList');
  synList.innerHTML = '';
  for (const d of boardState.activeDomains) {
    const nextBp = d.tiers.find(t => t > d.count) || d.tiers[d.tiers.length - 1];
    const row = document.createElement('div');
    row.className = `syn-row ${d.tier > 0 ? 'active' : ''}`;
    row.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:6px;">${getDomainIcon(d.id, d.color, 17)}${d.name}</span>
      <span class="syn-badge" style="background:${d.tier > 0 ? d.color : '#6C5A55'}">${d.count}/${nextBp}</span>
    `;
    row.addEventListener('mousemove', (e) => showTooltip(
      `<div style="color:${d.color};font-weight:900;font-size:13.5px;">${d.name} ${d.en} (${d.count} 單位 · ${d.tier > 0 ? `T${d.tier} 啟動` : '未啟動'})</div><div style="margin-top:4px;">${d.bonusDesc}</div>`, e
    ));
    row.addEventListener('mouseleave', hideTooltip);
    synList.appendChild(row);
  }

  if (state.globalRelics.length > 0) {
    const relDiv = document.createElement('div');
    relDiv.style.marginTop = '4px';
    relDiv.innerHTML = `<div style="font-size:11px;font-weight:900;color:#FFD43B;margin-bottom:4px;">已持有遺物 (${state.globalRelics.length})</div>`;
    for (const r of state.globalRelics) {
      const rr = document.createElement('div');
      rr.className = 'syn-row';
      rr.style.cssText = `padding:4px 8px;font-size:11px;margin-bottom:4px;border-color:${r.color || '#FFD43B'}`;
      rr.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${getItemIcon(r.id, r.color || '#FFD43B', 18)}${r.name}</span>`;
      rr.addEventListener('mousemove', (e) => showTooltip(`<div style="color:${r.color || '#FFD43B'};font-weight:900;">${r.name}</div><div style="margin-top:3px;">${r.desc || ''}</div>`, e));
      rr.addEventListener('mouseleave', hideTooltip);
      relDiv.appendChild(rr);
    }
    synList.appendChild(relDiv);
  }

  // Dynamic "1 unit away" Fate Hint! (Hidden on Wave 1–2 during Run 1 tutorial!)
  const fateEl = document.getElementById('fateContainer');
  fateEl.innerHTML = '';
  fateEl.style.display = showFate ? 'block' : 'none';
  if (showFate && boardState.activeFates.length > 0) {
    for (const f of boardState.activeFates) {
      const fp = document.createElement('div');
      fp.className = 'fate-pill';
      fp.style.marginBottom = '4px';
      fp.textContent = `★ 宿命啟動：${f.name}`;
      fp.addEventListener('mousemove', (e) => showTooltip(`<div style="color:#FFD43B;font-weight:900;">${f.name}</div><div style="margin-top:4px;">${f.desc}</div><div style="margin-top:4px;color:#38D9A9;">${f.quote || ''}</div>`, e));
      fp.addEventListener('mouseleave', hideTooltip);
      fateEl.appendChild(fp);
    }
  } else if (showFate) {
    const ownedSet = new Set(boardState.computedUnits.map(u => u.def.id));
    const nearFate = DATA.fates.find(f => f.require.filter(id => ownedSet.has(id)).length === f.require.length - 1) || DATA.fates[6];
    const names = nearFate.require.map(id => DATA.unitsById[id]?.name || id).join(' ＋ ');
    const fp = document.createElement('div');
    fp.className = 'fate-pill inactive';
    fp.textContent = `宿命提示：湊齊【${names}】觸發「${nearFate.name}」`;
    fp.addEventListener('mouseenter', () => triggerUnlockHintOnce('fate', '宿命彩蛋提示', '湊齊左下提示的跨神話組合上陣，可觸發隱藏金色強效被動！'));
    fp.addEventListener('mousemove', (e) => showTooltip(`<div style="color:#FFD43B;font-weight:900;">${nearFate.name}</div><div style="margin-top:4px;">${nearFate.desc}</div>`, e));
    fp.addEventListener('mouseleave', hideTooltip);
    fateEl.appendChild(fp);
  }

  // Center: 5×5 Astral Altar (with Terrain Tiles + Live Preview + Targeting Mode!)
  const gridEl = document.getElementById('altarGrid');
  gridEl.innerHTML = '';
  const statsMap = new Map(boardState.computedUnits.map(u => [`${u.r},${u.c}`, u]));
  const selTargets = getSelectedTargetsMap();

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cell = document.createElement('div');
      const locked = isCellLocked(r, c, state.altarLevel);
      const slot = state.grid[r][c];
      const def = slot ? DATA.unitsById[slot.unitId] : null;
      const tileType = state.altarTiles[`${r},${c}`] || null;
      const isSel = state.selectedCell && state.selectedCell[0] === r && state.selectedCell[1] === c && slot;
      const targetInfo = selTargets.get(`${r},${c}`);
      const targetCls = !locked && targetInfo ? (slot ? 'conduit-target-active' : 'conduit-target-empty') : '';

      let tModeCls = '';
      if (state.targeting && !locked) {
        const valid = slot && (
          (state.targeting.type === 'duplicator' && slot.star < 3) ||
          (state.targeting.type === 'engrave' && !def.isRelicTile)
        );
        tModeCls = valid ? 'target-valid' : 'target-dim';
      }

      const isTutCellHi = isTutRunActive() && state.waveIndex === 0 && (
        (state.tutStep === 'place' && state.tutAutoDeployedCell && state.tutAutoDeployedCell[0] === r && state.tutAutoDeployedCell[1] === c) ||
        (state.tutStep === 'rotate' && isSel)
      );
      const deltaPop = state.cellDeltas[`${r},${c}`] || '';

      cell.className = `cell ${locked ? 'locked' : ''} ${tileType ? `tile-${tileType}` : ''} ${slot ? 'occupied' : ''} ${isSel ? 'selected' : ''} ${targetCls} ${tModeCls} ${isTutCellHi ? 'tut-highlight' : ''}`;

      const tileIco = tileType === 'nexus' ? UI_ICONS.terrainNexus(10) : tileType === 'abyss' ? UI_ICONS.terrainAbyss(10) : tileType === 'bastion' ? UI_ICONS.terrainBastion(10) : '';
      const tileBadgeHtml = (!locked && tileType)
        ? `<div class="tile-tag ${TERRAIN_META[tileType].cls}" style="display:inline-flex;align-items:center;gap:2px;">${tileIco}${TERRAIN_META[tileType].label}</div>` : '';

      if (locked) {
        cell.innerHTML = UI_ICONS.lock(24);
        cell.title = '升級祭壇解鎖此格';
      } else if (slot) {
        const comp = statsMap.get(`${r},${c}`);
        const buffCnt = comp?.breakdown?.conduitSources?.length || 0;
        cell.draggable = true;
        cell.innerHTML = `
          <div class="cell-top-stripe" style="background:${PANTHEON_COLORS[def.pantheon] || '#FFD43B'}"></div>
          ${tileBadgeHtml}
          ${isSel && !tileType ? '<div class="sel-arrow-badge"></div>' : ''}
          ${buffCnt > 0 ? `<div class="buff-count-badge">+${buffCnt}導</div>` : ''}
          ${slot.star > 1 ? `<div class="star-tag">${'★'.repeat(slot.star)}</div>` : ''}
          ${deltaPop ? `<div class="cell-delta-pop">${deltaPop}</div>` : ''}
          <img class="cell-art" src="${getPortraitUrl(def.id)}" alt="${def.name}" />
          <div class="cell-scrim"></div>
          <div class="cell-label">
            <div class="cell-name">${def.name}${slot.engravings?.length ? ' ✦' : ''}</div>
            <div class="cell-stats">${def.isRelicTile ? '4向增幅' : `${comp.atk} / ${comp.maxHp}`}</div>
          </div>
        `;
        cell.addEventListener('dragstart', () => { state.dragSource = { type: 'grid', r, c }; });
        cell.addEventListener('dragend', () => { state.dragSource = null; state.hoverPreview = null; renderConduitSvg(); });
      } else {
        cell.innerHTML = `
          ${tileBadgeHtml}
          ${targetInfo ? '<div class="conduit-empty-star">★</div>' : '<div style="font-size:20px;color:#63413B;font-weight:900;margin-bottom:34px;">+</div>'}
        `;
      }

      if (!locked) {
        if (tileType) {
          cell.addEventListener('mousemove', (e) => {
            if (!slot) showTooltip(`<div style="color:#FFD43B;font-weight:900;">祭壇特殊神脈格</div><div style="margin-top:3px;">${TERRAIN_META[tileType].desc}</div>`, e);
          });
          cell.addEventListener('mouseleave', hideTooltip);
        }
        cell.addEventListener('click', () => {
          if (state.targeting) {
            if (slot) handleTargetingClick(slot);
            else { state.targeting = null; renderAll(); }
            return;
          }
          if (state.selectedBench !== null && state.bench[state.selectedBench]) {
            moveBenchToGrid(state.selectedBench, r, c);
          } else if (state.selectedCell && !slot && state.grid[state.selectedCell[0]][state.selectedCell[1]]) {
            moveOrSwap(state.selectedCell[0], state.selectedCell[1], r, c);
          } else if (slot) {
            state.selectedCell = [r, c]; state.selectedBench = null;
            renderAll();
          }
        });
        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (slot) { state.selectedCell = [r, c]; state.selectedBench = null; rotateSelected(); }
        });
        cell.addEventListener('dragover', (e) => {
          e.preventDefault();
          cell.classList.add('drag-over');
          if (state.dragSource) {
            const srcSlot = state.dragSource.type === 'grid'
              ? state.grid[state.dragSource.r]?.[state.dragSource.c]
              : state.bench[state.dragSource.i];
            if (srcSlot) {
              state.hoverPreview = { r, c, def: DATA.unitsById[srcSlot.unitId], rot: srcSlot.rot || 0 };
              renderConduitSvg();
            }
          }
        });
        cell.addEventListener('dragleave', () => { cell.classList.remove('drag-over'); });
        cell.addEventListener('drop', (e) => {
          e.preventDefault();
          cell.classList.remove('drag-over');
          if (state.dragSource?.type === 'grid') moveOrSwap(state.dragSource.r, state.dragSource.c, r, c);
          else if (state.dragSource?.type === 'bench') moveBenchToGrid(state.dragSource.i, r, c);
          state.dragSource = null;
        });
      }
      gridEl.appendChild(cell);
    }
  }

  renderConduitSvg();

  // Right: Unit Inspector (Portrait + Ability + Stat Breakdown + Rotate [R] + Sell)
  const insp = document.getElementById('inspectorBody');
  const selSlot = state.selectedBench !== null
    ? state.bench[state.selectedBench]
    : (state.selectedCell ? state.grid[state.selectedCell[0]]?.[state.selectedCell[1]] : null);
  if (!selSlot) {
    insp.innerHTML = `<div class="info-card">點擊祭壇或備戰席單位檢視技能、增幅拆解、按 [R] 旋轉導流或出售。</div>`;
  } else {
    const def = DATA.unitsById[selSlot.unitId];
    const starScale = selSlot.star === 3 ? 2.15 : selSlot.star === 2 ? 1.55 : 1.0;
    const comp = state.selectedBench !== null
      ? {
          atk: def.isRelicTile ? 0 : Math.round(def.atk * starScale),
          baseAtk: def.isRelicTile ? 0 : Math.round(def.atk * starScale),
          maxHp: Math.round(def.hp * starScale),
          atkSpeed: def.atkSpeed,
          shield: 0,
          def,
          breakdown: { bonusAtk: 0, conduitSources: [], engravings: selSlot.engravings || [], tileType: null },
        }
      : statsMap.get(`${state.selectedCell[0]},${state.selectedCell[1]}`);

    const activeDirs = getRotatedDirs(def.conduitDirs || [], selSlot.rot || 0);
    const domainPills = comp.def.domains.map(id => {
      const dd = DATA.domains.find(x => x.id === id);
      return `<span class="syn-badge" style="background:${dd.color}">${dd.name}</span>`;
    }).join(' ');
    const refund = getSellRefund(selSlot, def);
    const tMeta = TIER_META[def.tier || 1] || TIER_META[1];
    const bonusAtkHtml = comp.breakdown?.bonusAtk > 0 ? `<span style="color:#40C057;font-size:11px;">(+${comp.breakdown.bonusAtk})</span>` : '';
    const sourcesHtml = comp.breakdown?.conduitSources?.length
      ? `<div style="margin-top:4px;color:#38D9A9;font-size:11px;"><b>正接收導流：</b>${comp.breakdown.conduitSources.map(s => `←${s.fromName}`).join(' ')}</div>`
      : '';
    const engraveHtml = (selSlot.engravings?.length)
      ? `<div style="margin-top:4px;color:#FFD43B;font-size:11px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;"><b>已裝刻印：</b>${selSlot.engravings.map(e => `<span style="display:inline-flex;align-items:center;gap:2px;">${getItemIcon(e.id, e.color, 15)}${e.name}</span>`).join(' ')}</div>`
      : '';
    const tileHtml = comp.breakdown?.tileType
      ? `<div style="margin-top:4px;color:#74C0FC;font-size:11px;"><b>神脈格加成：</b>${TERRAIN_META[comp.breakdown.tileType].desc}</div>`
      : '';

    insp.innerHTML = `
      <div class="inspector-portrait">
        <img src="${getPortraitUrl(def.id)}" alt="${def.name}" />
        <div class="inspector-portrait-overlay">
          <div>
            <div style="font-weight:900;font-size:18px;color:#FFD43B;text-shadow:0 2px 2px #000;">${def.name} ${'★'.repeat(selSlot.star)}</div>
            <div style="font-size:11px;color:#FFF5EA;font-weight:800;">
              <span style="color:${tMeta.color}">${tMeta.label}</span> · ${def.pantheonName}${state.selectedBench !== null ? ' · 備戰席' : ''}
            </div>
          </div>
          <div style="display:flex;gap:4px;">${domainPills}</div>
        </div>
      </div>
      <div class="stat-strip">
        <span style="color:#FFD43B">${UI_ICONS.atk(13)} ${comp.atk}${bonusAtkHtml}</span>
        <span style="color:#FF8787">${UI_ICONS.hp(13)} ${comp.maxHp}</span>
        <span style="color:#66D9E8">${UI_ICONS.spd(13)} ${comp.atkSpeed}</span>
        ${comp.shield > 0 ? `<span style="color:#74C0FC">${UI_ICONS.shield(13)} ${comp.shield}</span>` : ''}
      </div>
      <div class="info-card">
        <div style="color:#38D9A9;font-weight:900;margin-bottom:2px;">神明固有技能</div>
        <div>${def.abilityDesc || '基礎神格作戰'}</div>
      </div>
      <div class="info-card" style="display:flex;gap:9px;align-items:center;">
        ${renderDirCompassHtml(activeDirs, def.isRelicTile, true)}
        <div style="flex:1;">
          <div style="color:#FFD43B;font-weight:900;margin-bottom:2px;">空間導流（${activeDirs.map(d => DIR_LABELS[d]).join(' ')}）</div>
          <div>${formatConduitDesc(def, selSlot.rot || 0)}</div>
          ${sourcesHtml}${engraveHtml}${tileHtml}
        </div>
      </div>
      <div class="info-card" style="color:#DFC9B8;font-size:11px;">「${def.lore}」</div>
      <div style="display:flex;gap:7px;margin-top:auto;">
        ${state.selectedBench === null ? `<button class="btn-chunky ${isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'rotate' ? 'tut-highlight' : ''}" id="btnRotateUnit" style="flex:1;background:#339AF0;padding:7px;font-size:12px;">${UI_ICONS.rotate(13)} 旋轉 [R]</button>` : ''}
        <button class="btn-chunky" id="btnSellUnit" style="flex:1;background:#C92A2A;padding:7px;font-size:12px;">${UI_ICONS.coin(13)} 出售 +${refund}G [S]</button>
      </div>
    `;
    const rotBtn = document.getElementById('btnRotateUnit');
    if (rotBtn) rotBtn.onclick = rotateSelected;
    document.getElementById('btnSellUnit').onclick = sellSelected;
  }

  // Bottom: 4 or 5-Slot Structured Shop (with Merge-Ready Badges!)
  const shopEl = document.getElementById('shopCards');
  shopEl.className = `shop-cards ${state.shop.length >= 5 ? 'slots-5' : ''}`;
  shopEl.innerHTML = '';
  const altarFull = countPlaced() >= cfg.deployCap;
  const ownedMap = getOwnedCounts();

  const firstAffordableIdx = state.shop.findIndex(it => {
    if (!it || it.sold || it.banished) return false;
    const d = DATA.unitsById[it.unitId];
    return state.gold >= getShopPrice(it, d);
  });

  state.shop.forEach((item, idx) => {
    const def = DATA.unitsById[item.unitId];
    const tMeta = TIER_META[def.tier || 1] || TIER_META[1];
    const price = getShopPrice(item, def);
    const cantAfford = state.gold < price;
    const ownedCount = ownedMap[def.id]?.[item.star || 1] || 0;
    const isMergeReady = !item.sold && !item.banished && ownedCount >= 2;
    const isTutBuyHi = isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy' && idx === firstAffordableIdx;
    const card = document.createElement('div');
    card.className = `shop-card tier-${def.tier || 1} ${item.sold ? 'sold' : ''} ${item.banished ? 'banished' : ''} ${item.star >= 2 ? 'two-star-offer' : ''} ${isTutBuyHi ? 'tut-highlight' : ''}`;

    const dTags = def.domains.map(id => {
      const dd = DATA.domains.find(x => x.id === id);
      return `<span class="syn-badge" style="background:${dd.color};font-size:9.5px;padding:1px 5px;">${dd.name}</span>`;
    }).join(' ');
    const buyLabel = item.banished ? '已封印' : item.sold ? '已招募' : cantAfford ? `缺幣 ${price}G` : isMergeReady ? `升星 ${price}G` : altarFull ? `入備戰 ${price}G` : `${price}G [${idx + 1}]`;

    const topBadgeHtml = isMergeReady
      ? `<div class="offer-tag merge-ready">★ 買即升${'★'.repeat((item.star || 1) + 1)}!</div>`
      : (item.badge && !item.sold && !item.banished
        ? `<div class="offer-tag ${item.badge === '共鳴推薦' ? 'bias' : ''}">${item.star >= 2 ? '★★ ' : ''}${item.badge}</div>`
        : (ownedCount === 1 && !item.sold && !item.banished ? `<div class="offer-tag" style="background:#74C0FC;">持有 1/3</div>` : ''));

    const statRowHtml = def.isRelicTile
      ? `<div class="shop-stat-row" style="color:#38D9A9;">${UI_ICONS.rift(12)} 四向神器發電格</div>`
      : `<div class="shop-stat-row">
           <span style="color:#FFD43B">${UI_ICONS.atk(12)} ${def.atk}</span>
           <span style="color:#FF8787">${UI_ICONS.hp(12)} ${def.hp}</span>
         </div>`;

    card.innerHTML = `
      ${topBadgeHtml}
      ${showBanish && !item.sold && !item.banished && state.banishLeft > 0 ? `<button class="banish-btn" title="封印驅逐：本局不再出現（不補發新卡）">封</button>` : ''}
      <div class="shop-thumb"><img src="${getPortraitUrl(def.id)}" alt="${def.name}" /><span class="tier-pill" style="background:${tMeta.color}">${tMeta.label}</span></div>
      <div class="shop-meta">
        <div>
          <div style="display:flex;align-items:center;gap:5px;padding-right:22px;">
            <span style="font-size:14px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${def.name}${item.star >= 2 ? '★★' : ''}</span>
            <span style="font-size:10px;font-weight:900;color:${PANTHEON_COLORS[def.pantheon]};white-space:nowrap;">${def.pantheonName}</span>
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${dTags}</div>
        </div>
        ${statRowHtml}
        <div style="display:flex;align-items:center;gap:5px;">
          ${renderDirCompassHtml(def.conduitDirs, def.isRelicTile, false)}
          <div class="shop-buy-bar ${cantAfford && !item.sold ? 'cant-afford' : ''}" style="flex:1;">${buyLabel}</div>
        </div>
      </div>
    `;
    const bBtn = card.querySelector('.banish-btn');
    if (bBtn) bBtn.onclick = (e) => banishShopSlot(idx, e);
    card.addEventListener('mousemove', (e) => showTooltip(
      `<div style="color:${tMeta.color};font-weight:900;">[${tMeta.label}] ${def.name} ${'★'.repeat(item.star || 1)} (${def.pantheonName})</div>
       <div style="margin-top:4px;color:#38D9A9;">${def.abilityDesc}</div>
       <div style="margin-top:4px;"><b>導流：</b>${formatConduitDesc(def, 0)}</div>
       <div style="margin-top:4px;color:#DFC9B8;">攻 ${def.atk} · 血 ${def.hp} · 速 ${def.atkSpeed}</div>`, e
    ));
    card.addEventListener('mouseleave', hideTooltip);
    card.onclick = () => buyShopSlot(idx);
    shopEl.appendChild(card);
  });

  // Bottom: 5-Slot Bidirectional Reserve Bench
  const benchGrid = document.getElementById('benchGrid');
  document.getElementById('benchCount').textContent = `${state.bench.filter(Boolean).length}/${BENCH_SIZE}`;
  benchGrid.innerHTML = '';
  state.bench.forEach((bSlot, i) => {
    const el = document.createElement('div');
    const bDef = bSlot ? DATA.unitsById[bSlot.unitId] : null;
    const validTarget = state.targeting && bSlot && (
      (state.targeting.type === 'duplicator' && bSlot.star < 3) ||
      (state.targeting.type === 'engrave' && !bDef.isRelicTile)
    );
    const isTutBenchHi = isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'place' && !state.tutAutoDeployedCell && !!bSlot;
    el.className = `bench-slot ${bSlot ? 'occupied' : ''} ${state.selectedBench === i ? 'selected' : ''} ${validTarget ? 'target-valid' : ''} ${isTutBenchHi ? 'tut-highlight' : ''}`;
    if (bSlot) {
      el.draggable = true;
      el.innerHTML = `
        <img class="cell-art" src="${getPortraitUrl(bDef.id)}" alt="${bDef.name}" />
        <div class="cell-scrim"></div>
        ${bSlot.star > 1 ? `<div class="star-tag" style="font-size:9px;top:3px;right:3px;">${'★'.repeat(bSlot.star)}</div>` : ''}
        <div class="cell-label"><div class="cell-name" style="font-size:9.5px;">${bDef.name}${bSlot.engravings?.length ? '✦' : ''}</div></div>
      `;
      el.addEventListener('dragstart', () => { state.dragSource = { type: 'bench', i }; });
      el.addEventListener('dragend', () => { state.dragSource = null; state.hoverPreview = null; renderConduitSvg(); });
      el.onclick = () => {
        if (state.targeting) { handleTargetingClick(bSlot); return; }
        if (state.selectedCell && state.grid[state.selectedCell[0]][state.selectedCell[1]]) {
          moveGridToBench(state.selectedCell[0], state.selectedCell[1], i);
        } else {
          state.selectedBench = i; state.selectedCell = null; renderAll();
        }
      };
    } else {
      el.innerHTML = `<div style="font-size:16px;color:#5C3A33;font-weight:900;margin-bottom:46px;">+</div>`;
      el.onclick = () => {
        if (state.targeting) { state.targeting = null; renderAll(); return; }
        if (state.selectedCell && state.grid[state.selectedCell[0]][state.selectedCell[1]]) {
          moveGridToBench(state.selectedCell[0], state.selectedCell[1], i);
        }
      };
    }
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag-over'); });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', (e) => {
      e.preventDefault(); el.classList.remove('drag-over');
      if (state.dragSource?.type === 'grid') moveGridToBench(state.dragSource.r, state.dragSource.c, i);
      else if (state.dragSource?.type === 'bench') swapBenchSlots(state.dragSource.i, i);
      state.dragSource = null;
    });
    benchGrid.appendChild(el);
  });

  const freezeBtn = document.getElementById('btnFreeze');
  freezeBtn.style.display = showFreeze ? 'inline-block' : 'none';
  freezeBtn.textContent = `凍結:${state.shopFrozen ? '開' : '關'} [F]`;

  const fightBtn = document.getElementById('btnFight');
  fightBtn.classList.toggle('tut-highlight', isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'fight');

  renderTutGuideBar();
  saveActiveRun();
}

function renderConduitSvg() {
  const svg = document.getElementById('conduitSvg');
  const cellCenter = (i) => i * 114 + 50;
  const svgParts = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = state.grid[r][c];
      if (!slot) continue;
      const def = DATA.unitsById[slot.unitId];
      const activeDirs = getRotatedDirs(def.conduitDirs || [], slot.rot || 0);
      const isSelectedSource = state.selectedCell && state.selectedCell[0] === r && state.selectedCell[1] === c;
      const cx = cellCenter(c);
      const cy = cellCenter(r);
      const activeColor = def.isRelicTile ? '#38D9A9' : '#FFD43B';

      for (const dir of activeDirs) {
        const [dr, dc] = DIR_OFFSETS[dir];
        const nr = r + dr, nc = c + dc;
        const inBounds = nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE;
        const targetSlot = inBounds ? state.grid[nr][nc] : null;
        const hasTarget = !!targetSlot;
        const lockedTarget = inBounds && isCellLocked(nr, nc, state.altarLevel);

        const oppositeDir = { up: 'down', down: 'up', left: 'right', right: 'left' }[dir];
        const targetDirs = targetSlot ? getRotatedDirs(DATA.unitsById[targetSlot.unitId]?.conduitDirs || [], targetSlot.rot || 0) : [];
        const isMutual = hasTarget && targetDirs.includes(oppositeDir);
        const laneShift = isMutual ? 15 : 0;
        const ox = -dr * laneShift;
        const oy = dc * laneShift;

        const baseX = cx + dc * 48 + ox;
        const baseY = cy + dr * 48 + oy;
        const tipX = cx + dc * (hasTarget ? 64 : 61) + ox;
        const tipY = cy + dr * (hasTarget ? 64 : 61) + oy;
        const px = -dr * (isSelectedSource ? 10 : 8.5);
        const py = dc * (isSelectedSource ? 10 : 8.5);
        const p1 = `${baseX + px},${baseY + py}`;
        const p2 = `${baseX - px},${baseY - py}`;
        const tip = `${tipX},${tipY}`;

        if (hasTarget) {
          svgParts.push(
            `<polygon points="${p1} ${p2} ${tip}" fill="${activeColor}" stroke="#140B0C" stroke-width="3" stroke-linejoin="round" style="filter:drop-shadow(0 0 5px ${activeColor});"/>`
          );
        } else if (inBounds) {
          const fill = isSelectedSource ? activeColor : (lockedTarget ? '#3A2624' : '#7A5B32');
          const opacity = isSelectedSource ? '1' : (lockedTarget ? '0.52' : '0.92');
          svgParts.push(
            `<polygon points="${p1} ${p2} ${tip}" fill="${fill}" fill-opacity="${opacity}" stroke="#140B0C" stroke-width="2.4" stroke-linejoin="round"/>`
          );
        } else {
          const edgeTipX = cx + dc * 56;
          const edgeTipY = cy + dr * 56;
          svgParts.push(
            `<polygon points="${baseX + px * 0.72},${baseY + py * 0.72} ${baseX - px * 0.72},${baseY - py * 0.72} ${edgeTipX},${edgeTipY}" fill="#6B3030" fill-opacity="0.7" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`
          );
        }
      }
    }
  }

  // Live Dragover Preview Conduit Arrows!
  if (state.hoverPreview) {
    const { r, c, def, rot } = state.hoverPreview;
    const cx = cellCenter(c), cy = cellCenter(r);
    for (const dir of getRotatedDirs(def.conduitDirs || [], rot)) {
      const [dr, dc] = DIR_OFFSETS[dir];
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const sx = cx + dc * 48, sy = cy + dr * 48;
      const ex = cx + dc * 66, ey = cy + dr * 66;
      svgParts.push(
        `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="#38D9A9" stroke-width="5" stroke-linecap="round" class="conduit-flow-line"/>`
      );
    }
  }

  svg.innerHTML = svgParts.join('');
}

// ============================================================================
// FIGMA SCREEN 01 (TITLE), SCREEN 02 (AVATAR), SCREEN 03 (MAP), SCREEN 09 (CODEX)
// ============================================================================
function showTitleScreen() {
  stopBattle();
  document.getElementById('modalOverlay').classList.remove('show');
  document.getElementById('sandboxBar').classList.remove('show');
  const contBtn = document.getElementById('btnTitleContinue');
  contBtn.style.display = state.runStarted ? 'block' : 'none';
  if (state.runStarted) {
    const av = AVATARS.find(a => a.id === state.avatarId) || AVATARS[0];
    contBtn.textContent = `▶ 繼續當前遠征（Wave ${Math.min(DATA.waves.length || 4, state.waveIndex + 1)}/4 · ${av.name}）`;
  }
  const skipBtn = document.getElementById('btnTitleSkipTut');
  if (skipBtn) skipBtn.style.display = isTutRunActive() ? 'block' : 'none';
  const fbBtn = document.getElementById('btnTitleFeedback');
  if (fbBtn) fbBtn.style.display = getFeedbackFormUrl() ? 'block' : 'none';
  document.getElementById('titleScreen').classList.add('show');
  renderTutGuideBar();
}

function showSettingsModal(fromTitle = false) {
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  const prefs = loadGamePrefs();
  const defSpd = prefs.defaultBattleSpeed || 1;
  card.innerHTML = `
    <div style="text-align:left;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h2 style="color:#FFD43B;margin:0;font-size:21px;">${UI_ICONS.gear(18)} 音效、氛圍 BGM 與遊戲設定</h2>
        <button class="btn-chunky" id="btnCloseSettings" style="background:#5C3A33;padding:6px 16px;font-size:12.5px;">關閉 [ESC]</button>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">背景氛圍音樂（暗黑星界 BGM）</div>
          <div style="font-size:11.5px;color:#DFC9B8;">純程序化輕量氛圍音景，免外部音檔</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn-chunky" id="setBgmToggle" style="background:${sfx.bgmEnabled ? '#2B8A3E' : '#5C3A33'};padding:5px 12px;font-size:12px;">${sfx.bgmEnabled ? '開啟' : '關閉'}</button>
          <input type="range" id="setBgmSlider" min="0" max="100" value="${Math.round(sfx.bgmVolume * 100)}" />
          <span id="setBgmVal" style="width:36px;text-align:right;font-weight:900;color:#FFD43B;">${Math.round(sfx.bgmVolume * 100)}%</span>
        </div>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">戰鬥與操作音效（SFX）</div>
          <div style="font-size:11.5px;color:#DFC9B8;">點擊、旋轉導流、合星、暴擊與星象音效</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn-chunky" id="setSfxTest" style="background:#339AF0;padding:5px 12px;font-size:12px;">試聽</button>
          <input type="range" id="setSfxSlider" min="0" max="100" value="${Math.round(sfx.sfxVolume * 100)}" />
          <span id="setSfxVal" style="width:36px;text-align:right;font-weight:900;color:#FFD43B;">${Math.round(sfx.sfxVolume * 100)}%</span>
        </div>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">預設戰鬥倍速（非教學局生效）</div>
          <div style="font-size:11.5px;color:#DFC9B8;">教學局第一場自動維持 1x 便於觀察</div>
        </div>
        <div style="display:flex;gap:6px;">
          ${[1, 2, 3].map(s => `<button class="btn-chunky set-spd-btn" data-spd="${s}" style="background:${defSpd === s ? '#FFD43B' : '#4A302B'};color:${defSpd === s ? '#140B0C' : '#FFF'};padding:5px 14px;font-size:12.5px;">${s}x</button>`).join('')}
        </div>
      </div>
      <div class="settings-row" style="margin-bottom:0;">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">新手引導教學狀態</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${isTutorialCompleted() ? '已完成（目前所有系統皆為全開放狀態）' : '進行中（Run 1 漸進式引導）'}</div>
        </div>
        <button class="btn-chunky" id="setToggleTut" style="background:#7950F2;padding:6px 14px;font-size:12px;">${isTutorialCompleted() ? '重啟 Run 1 教學' : '跳過教學（全開放）'}</button>
      </div>
    </div>
  `;
  modal.classList.add('show');
  renderTutGuideBar();
  const closeFn = () => {
    modal.classList.remove('show');
    if (fromTitle) document.getElementById('titleScreen').classList.add('show');
    renderTutGuideBar();
  };
  document.getElementById('btnCloseSettings').onclick = closeFn;
  document.getElementById('setBgmToggle').onclick = () => {
    sfx.ensure();
    sfx.setBgmEnabled(!sfx.bgmEnabled);
    showSettingsModal(fromTitle);
  };
  document.getElementById('setBgmSlider').oninput = (e) => {
    sfx.ensure();
    const v = Number(e.target.value) / 100;
    sfx.setBgmVolume(v);
    document.getElementById('setBgmVal').textContent = `${e.target.value}%`;
  };
  document.getElementById('setSfxSlider').oninput = (e) => {
    const v = Number(e.target.value) / 100;
    sfx.setSfxVolume(v);
    document.getElementById('setSfxVal').textContent = `${e.target.value}%`;
  };
  document.getElementById('setSfxTest').onclick = () => { sfx.ensure(); sfx.playMerge(); };
  card.querySelectorAll('.set-spd-btn').forEach(btn => {
    btn.onclick = () => {
      const spd = Number(btn.dataset.spd);
      saveGamePrefs({ defaultBattleSpeed: spd });
      state.battleSpeed = spd;
      document.getElementById('btnSpeed').textContent = `倍速：${spd}x [X]`;
      showSettingsModal(fromTitle);
    };
  });
  document.getElementById('setToggleTut').onclick = () => {
    if (isTutorialCompleted()) {
      resetTutorialState();
      showToast('已重設為 Run 1 漸進教學（開新局生效）', true);
    } else {
      markTutorialCompleted(true, true);
    }
    showSettingsModal(fromTitle);
  };
}

function showStoryPrologue() {
  document.getElementById('titleScreen').classList.remove('show');
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  const pacts = countCompletedPacts();
  const skipTutBtnHtml = isTutRunActive()
    ? `<button class="btn-chunky" id="btnPrologueSkipTut" style="background:#3B251D;border-color:#FFD43B;color:#FFD43B;padding:5px 12px;font-size:12px;">⏭ 跳過教學（全開放）</button>`
    : '';
  card.innerHTML = `
    <div style="text-align:left;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="font-size:11.5px;color:#38D9A9;font-weight:900;letter-spacing:2px;">PANTHEON ECLIPSE · 選擇星使化身</div>
        <div style="display:flex;gap:8px;">
          ${skipTutBtnHtml}
          <button class="btn-chunky" id="btnBackTitle" style="background:#5C3A33;padding:5px 14px;font-size:12px;">← 返回標題</button>
        </div>
      </div>
      <h1 style="color:#FFD43B;font-size:26px;margin:4px 0 8px;">神蝕：逆弒拉萊耶</h1>
      <p style="color:#FFF5EA;font-size:13px;line-height:1.65;margin:0 0 12px;">
        你曾在拉萊耶的夢境中被捏塑為吞神之器——直到奧林匹斯廢墟裡那一縷<b>普羅米修斯殘火</b>，燒斷了克蘇魯貫穿你脊骨的奴役觸鬚。
        選擇你的覺醒化身，在 5×5 星界祭壇上（按 <b>[R]</b> 可旋轉導流方向）踏過希臘、北歐與埃及，親手逆弒你的造物主！
        ${pacts > 0 ? `<br/><span style="color:#38D9A9;font-weight:900;">✦ 已繼承跨局星使秘契 ×${pacts}（全隊永久暴擊 +${pacts * 5}%）</span>` : ''}
      </p>
      <div style="font-size:12px;font-weight:900;color:#FFD43B;margin-bottom:6px;">選擇本局星使化身（決定起始陣容與 [SPACE] 專屬干預技）：</div>
      <div class="spoils-grid">
        ${AVATARS.map(av => `
          <div class="spoil-card" data-av="${av.id}" style="border-color:${av.color};padding:12px;">
            <div style="display:flex;gap:10px;align-items:center;">
              <img src="${getPortraitUrl(av.portrait)}" style="width:54px;height:54px;border-radius:10px;border:2.5px solid #140B0C;object-fit:cover;" />
              <div>
                <div style="font-size:10px;color:${av.color};font-weight:900;">${av.title}</div>
                <div style="font-size:16px;font-weight:900;color:#FFF;">${av.name}</div>
              </div>
            </div>
            <div style="font-size:11.5px;color:#FFF5EA;line-height:1.45;">
              <b style="color:${av.color};">[SPACE] ${av.snapName}</b>：${av.snapDesc}
            </div>
            <div style="font-size:11px;color:#DFC9B8;">開局：${av.starter.map(id => DATA.unitsById[id]?.name || id).join(' ＋ ')}</div>
            <div class="shop-buy-bar" style="background:${av.color}">以此化身出征</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  modal.classList.add('show');
  renderTutGuideBar();
  document.getElementById('btnBackTitle').onclick = showTitleScreen;
  const pSkip = document.getElementById('btnPrologueSkipTut');
  if (pSkip) {
    pSkip.onclick = () => {
      markTutorialCompleted(true, true);
      showStoryPrologue();
    };
  }
  card.querySelectorAll('[data-av]').forEach(el => {
    el.onclick = () => {
      sfx.ensure();
      sfx.playMerge();
      state.runStarted = true;
      initNewRun(el.dataset.av);
      if (isTutRunActive()) {
        // Task 006 UX: Run 1 enters Altar Prep directly (saves 1 click-tax layer in first 60s!);
        // World Map dramatically reveals after beating Wave 1!
        modal.classList.remove('show');
        renderAll();
      } else {
        showCampaignMap(null, '遠征啟程！單擊發光的【主線島嶼】進入星界祭壇整軍，或先闖入發光【支線裂隙】收服強力神明！');
      }
    };
  });
}

function showSideBranchMenu() {
  const prog = loadQuestProgress();
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <h2 style="color:#FFD43B;margin:0;">2 格微型支線裂隙（逐域解鎖・跨局連續劇）</h2>
      <button class="btn-chunky" id="btnCloseBr" style="background:#5C3A33;padding:6px 16px;">返回祭壇 [ESC]</button>
    </div>
    <p style="font-size:12px;color:#DFC9B8;margin:0 0 10px;text-align:left;">支線嚴格綁定「已踏足神域」，每條跨局永久紀錄 1/3 → 3/3 劇情進度，完結 3/3 將永久解鎖跨局星使秘契（全隊暴擊 +5%）！</p>
    ${DATA.sideBranches.map(br => {
      const unlocked = state.unlockedRealms.has(br.realm);
      const doneCount = prog[br.id] || 0;
      const step = Math.min(3, doneCount + 1);
      const doneThisRun = state.completedBranchesThisRun.has(br.id);
      const statusText = !unlocked ? '未踏足該神域（鎖定）' : doneThisRun ? '本局已完成' : '踏入裂隙 →';
      const statusColor = !unlocked ? '#8A746E' : doneThisRun ? '#8A746E' : '#38D9A9';
      return `
        <div class="choice-btn" data-br="${br.id}" style="display:flex;gap:14px;align-items:center;border-color:${unlocked ? br.color : '#4A302B'};opacity:${unlocked ? 1 : 0.52};">
          <img src="${getPortraitUrl(br.portrait)}" style="width:68px;height:68px;border-radius:10px;border:3px solid #140B0C;object-fit:cover;" />
          <div style="flex:1;">
            <div style="font-size:11px;font-weight:900;color:${br.color};">${br.tag} · 跨局已推進 ${doneCount}/3 章 ${doneCount >= 3 ? '(秘契已締結!)' : ''}</div>
            <div style="font-size:16px;font-weight:900;color:#FFF;">${br.name}</div>
            <div style="font-size:11.5px;color:#DFC9B8;">${unlocked ? `下一章：${br.chapters[step - 1].title}` : `需推進主線抵達【${br.realm === 'norse' ? 'Act II 北歐' : 'Act III 埃及'}】解鎖`}</div>
          </div>
          <span style="font-weight:900;font-size:13px;color:${statusColor};">${statusText}</span>
        </div>
      `;
    }).join('')}
  `;
  modal.classList.add('show');
  document.getElementById('btnCloseBr').onclick = () => modal.classList.remove('show');
  card.querySelectorAll('[data-br]').forEach(el => {
    el.onclick = () => {
      const br = DATA.sideBranches.find(x => x.id === el.dataset.br);
      if (!state.unlockedRealms.has(br.realm)) { sfx.playReject(); showToast('尚未踏足該神域！請推進主線波次後解鎖。'); return; }
      if (state.completedBranchesThisRun.has(br.id)) { sfx.playReject(); showToast('本局已完成此支線裂隙！'); return; }
      openSideBranchChapter(br);
    };
  });
}

function grantSideBranchReward(br, grantUnit = true) {
  const newStep = advanceQuestProgress(br.id);
  state.completedBranchesThisRun.add(br.id);
  if (br.rewardRelic && !state.globalRelics.some(r => r.id === br.rewardRelic.id)) {
    state.globalRelics.push(br.rewardRelic);
  }
  let unitMsg = '';
  if (grantUnit && br.unlockUnitId) {
    const uDef = DATA.unitsById[br.unlockUnitId];
    const star = br.rewardUnitStar || 2;
    const rewardObj = { unitId: br.unlockUnitId, star, rot: 0, engravings: [] };
    const empty = countPlaced() < getAltarConfig(state.altarLevel).deployCap ? findEmptyUnlockedCell() : null;
    if (empty) {
      state.grid[empty[0]][empty[1]] = rewardObj;
      unitMsg = `與 ${'★'.repeat(star)} ${uDef.name}`;
      tryAutoMerge(br.unlockUnitId);
    } else {
      const fb = state.bench.findIndex(b => !b);
      if (fb !== -1) {
        state.bench[fb] = rewardObj;
        unitMsg = `與 ${'★'.repeat(star)} ${uDef.name}（入備戰席）`;
        tryAutoMerge(br.unlockUnitId);
      } else if (atomicDirectMerge(br.unlockUnitId, star, rewardObj)) {
        unitMsg = `與 ${'★'.repeat(star)} ${uDef.name}（滿席直合升星！）`;
      } else {
        state.gold += 12;
        unitMsg = '（席位已滿折現 +12G）';
      }
    }
  }
  const pactNote = newStep === 3 ? '【已締結永久跨局秘契！】' : '';
  showToast(`★ ${br.name} 完成 (跨局 ${newStep}/3)！獲得【${br.rewardRelic.name}】${unitMsg} ${pactNote}`, true);
  renderAll();
}

function openSideBranchChapter(br) {
  const prog = loadQuestProgress();
  const idx = Math.min(2, prog[br.id] || 0);
  const chap = br.chapters[idx];
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');

  card.innerHTML = `
    <div style="display:flex;gap:20px;text-align:left;">
      <img src="${getPortraitUrl(br.portrait)}" style="width:200px;height:200px;border-radius:14px;border:4px solid #140B0C;object-fit:cover;flex-shrink:0;" />
      <div style="flex:1;">
        <div style="font-size:12px;color:${br.color};font-weight:900;">${br.name} · ${chap.title}</div>
        <p style="font-size:13.5px;color:#FFF5EA;line-height:1.65;margin:8px 0 12px;">${chap.dialogue}</p>
        ${(br.choices || []).map((ch, i) => `
          <button class="choice-btn" data-ch="${i}" style="border-color:${br.color};">
            <div style="font-weight:900;color:#FFD43B;">${ch.label}</div>
            <div style="font-size:12px;color:#DFC9B8;margin-top:2px;">${ch.sub}</div>
          </button>
        `).join('')}
        <button class="choice-btn" id="btnBackBr">← 返回遠征星圖</button>
      </div>
    </div>
  `;
  modal.classList.add('show');
  document.getElementById('btnBackBr').onclick = () => showCampaignMap();
  card.querySelectorAll('[data-ch]').forEach(el => {
    el.onclick = () => {
      const ch = br.choices[Number(el.dataset.ch)];
      if (ch.action === 'elite_battle' && !getCurrentBoardState().computedUnits.some(u => !u.def.isRelicTile)) {
        sfx.playReject();
        showToast('請至少部署 1 位可戰鬥神明再進入菁英試煉！');
        return;
      }
      if (ch.goldCost > 0 && state.gold < ch.goldCost) {
        sfx.playReject();
        showToast(`神幣不足！此選項需要 ${ch.goldCost}G`);
        return;
      }
      if (ch.goldCost > 0) state.gold -= ch.goldCost;
      if (ch.corruptionDelta !== 0) {
        state.corruption = Math.max(0, Math.min(100, state.corruption + ch.corruptionDelta));
      }
      modal.classList.remove('show');
      if (ch.action === 'elite_battle' && br.eliteWave) {
        startBattle(br.eliteWave, () => grantSideBranchReward(br, true), true);
      } else {
        sfx.playMerge();
        grantSideBranchReward(br, false);
      }
    };
  });
}

// Kingdom-Rush Style Interactive Diorama World Map (1-Click Campaign Hub + Hover Intel!)
function showCampaignMap(selectedKey = null, bannerNote = '') {
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.add('wide');

  const activeKey = (typeof selectedKey === 'string' && selectedKey) ? selectedKey : `wave_${state.waveIndex}`;
  const prog = loadQuestProgress();

  const wavePins = [
    { key: 'wave_0', idx: 0, x: 20, y: 54, short: 'Act I · 奧林匹斯', portrait: 'deep_one', lore: '希臘諸神廢墟，解封希臘神明與冥界裂隙。' },
    { key: 'wave_1', idx: 1, x: 48, y: 29, short: 'Act II · 阿斯加德', portrait: 'jotunn',   lore: '踏上崩毀彩虹橋，解封北歐神明（商店格1必出2★援軍！）與縛狼鎖裂隙。' },
    { key: 'wave_2', idx: 2, x: 61, y: 71, short: 'Act III · 杜阿特',  portrait: 'ammit',    lore: '穿越埃及砂岩金字塔，解封九柱諸神、王名圈轉職刻印與杜阿特審判庭。' },
    { key: 'wave_3', idx: 3, x: 81, y: 39, short: '終戰 · 沉沒拉萊耶', portrait: 'cthulhu',  lore: '直面你的造物主——拉萊耶沉睡者克蘇魯與雙深淵觸手！', isBoss: true },
  ];

  const branchPins = [
    { key: 'br_greek_underworld', id: 'greek_underworld', x: 11, y: 76, short: '冥界裂隙' },
    { key: 'br_norse_gleipnir',   id: 'norse_gleipnir',   x: 34, y: 41, short: '縛狼鎖裂隙' },
    { key: 'br_egypt_duat',       id: 'egypt_duat',       x: 75, y: 77, short: '杜阿特審判' },
  ];

  const routeSvg = `
    <svg class="map-route-svg" viewBox="0 0 1000 515" preserveAspectRatio="none">
      <path d="M 200 278 Q 335 280 390 215 Q 430 170 480 149" fill="none" stroke="#140B0C" stroke-width="8" stroke-linecap="round"/>
      <path d="M 200 278 Q 335 280 390 215 Q 430 170 480 149" fill="none" stroke="${state.waveIndex >= 1 ? '#40C057' : '#FFD43B'}" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round" class="conduit-flow-line"/>
      <path d="M 480 149 Q 575 185 595 258 Q 612 315 610 365" fill="none" stroke="#140B0C" stroke-width="8" stroke-linecap="round"/>
      <path d="M 480 149 Q 575 185 595 258 Q 612 315 610 365" fill="none" stroke="${state.waveIndex >= 2 ? '#40C057' : '#FFD43B'}" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round" class="conduit-flow-line"/>
      <path d="M 610 365 Q 720 350 770 285 Q 800 245 810 201" fill="none" stroke="#140B0C" stroke-width="8" stroke-linecap="round"/>
      <path d="M 610 365 Q 720 350 770 285 Q 800 245 810 201" fill="none" stroke="${state.waveIndex >= 3 ? '#38D9A9' : '#FFD43B'}" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round" class="conduit-flow-line"/>
      <line x1="200" y1="278" x2="110" y2="391" stroke="#9775FA" stroke-width="3" stroke-dasharray="5 5"/>
      <line x1="480" y1="149" x2="340" y2="211" stroke="#22B8CF" stroke-width="3" stroke-dasharray="5 5"/>
      <line x1="610" y1="365" x2="750" y2="396" stroke="#F59F00" stroke-width="3" stroke-dasharray="5 5"/>
    </svg>
  `;

  const mainNodesHtml = wavePins.map(wp => {
    const done = wp.idx < state.waveIndex;
    const cur = wp.idx === state.waveIndex;
    const cls = `${done ? 'done' : cur ? 'current' : 'locked'} ${wp.isBoss ? 'boss' : ''} ${activeKey === wp.key ? 'selected' : ''}`;
    return `
      <div class="map-node ${cls}" data-mnode="${wp.key}" style="left:${wp.x}%;top:${wp.y}%;">
        ${cur ? '<div class="map-vessel-beacon">▼ 點此整軍出征</div>' : ''}
        <div class="map-medallion"><img src="${getPortraitUrl(wp.portrait)}" alt="${wp.short}" /></div>
        <div class="map-node-label">${done ? '✓ ' : ''}${wp.short}</div>
      </div>
    `;
  }).join('');

  const showRift = tutAllows('side_rift');
  const sideNodesHtml = branchPins.map(bp => {
    const br = DATA.sideBranches.find(x => x.id === bp.id);
    if (!br) return '';
    const unlocked = showRift && state.unlockedRealms.has(br.realm);
    const doneRun = state.completedBranchesThisRun.has(br.id);
    const avail = unlocked && !doneRun;
    const step = prog[br.id] || 0;
    const cls = `side-rift ${showRift ? '' : 'tut-dim'} ${avail ? 'available' : ''} ${unlocked ? '' : 'locked'} ${doneRun ? 'done' : ''} ${activeKey === bp.key ? 'selected' : ''}`;
    return `
      <div class="map-node ${cls}" data-mnode="${bp.key}" style="left:${bp.x}%;top:${bp.y}%;">
        <div class="map-medallion" style="border-color:${unlocked ? br.color : '#4A302B'};"><img src="${getPortraitUrl(br.portrait)}" alt="${bp.short}" /></div>
        <div class="map-node-label" style="border-color:${br.color};">${!showRift ? `${UI_ICONS.lock(11)} ${bp.short} (Wave 3)` : `${doneRun ? '✓ ' : avail ? '★ ' : ''}${bp.short} (${step}/3)`}</div>
      </div>
    `;
  }).join('');

  const buildDetailHtml = (key) => {
    if (key.startsWith('wave_')) {
      const idx = Number(key.split('_')[1]);
      const w = DATA.waves[idx];
      const wp = wavePins[idx];
      const isCur = idx === state.waveIndex;
      const status = idx < state.waveIndex ? '已攻破' : isCur ? '當前主線目標（單擊節點直接進祭壇備戰）' : '尚未抵達';
      const enemyList = w.enemies.map(e => `${e.name}(${e.hp}血)`).join('、');
      return `
        <img src="${getPortraitUrl(wp.portrait)}" alt="${w.title}" />
        <div style="flex:1;">
          <div style="font-size:11px;font-weight:900;color:#FFD43B;">${w.act} · ${status}</div>
          <div style="font-size:16px;font-weight:900;color:#FFF;">${w.title} <span style="font-size:12px;color:#38D9A9;">（獎金 +${w.rewardGold}G ＋ 神殿利息 ＋ 三選一戰利品）</span></div>
          <div style="font-size:12px;color:#DFC9B8;margin-top:2px;">${wp.lore} ｜ <b>敵陣：</b>${enemyList}</div>
        </div>
        <button class="btn-chunky" id="btnMapAction" style="background:linear-gradient(180deg,#FFD43B,#E8590C);color:#140B0C;padding:10px 20px;font-size:14px;">${isCur ? '進祭壇整軍備戰 →' : '返回星界祭壇'}</button>
      `;
    }
    const brId = key.replace('br_', '');
    const br = DATA.sideBranches.find(x => x.id === brId);
    const unlocked = state.unlockedRealms.has(br.realm);
    const doneRun = state.completedBranchesThisRun.has(br.id);
    const step = prog[br.id] || 0;
    const chap = br.chapters[Math.min(2, step)];
    const btnLbl = !showRift ? '教學局 Wave 3 解鎖（跳過教學即開）' : !unlocked ? '尚未踏足此神域' : doneRun ? '本局已完成' : '直接闖入支線裂隙 →';
    return `
      <img src="${getPortraitUrl(br.portrait)}" alt="${br.name}" style="border-color:${br.color}" />
      <div style="flex:1;">
        <div style="font-size:11px;font-weight:900;color:${br.color};">${br.tag} · ${!showRift ? 'Run 1 教學保護（Wave 3 解鎖／第 2 局起全開）' : `跨局進度 ${step}/3 章`}</div>
        <div style="font-size:16px;font-weight:900;color:#FFF;">${br.name} — ${chap.title}</div>
        <div style="font-size:12px;color:#DFC9B8;margin-top:2px;">勝利／完成必得遺物【${br.rewardRelic.name}】＋ 強力神明援軍，集滿 3/3 締結永久跨局秘契！</div>
      </div>
      <button class="btn-chunky" id="btnMapEnterBranch" data-brid="${br.id}" style="background:${showRift && unlocked && !doneRun ? br.color : '#5C3A33'};color:${showRift && unlocked && !doneRun ? '#140B0C' : '#AAA'};padding:10px 20px;font-size:14px;">${btnLbl}</button>
    `;
  };

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <div>
        <h2 style="color:#FFD43B;margin:0;font-size:20px;">萬界收斂・逐域遠征星圖</h2>
        <div style="font-size:11.5px;color:#DFC9B8;">滑鼠懸停預覽各島敵陣與掉落，<b>單擊發光節點立即出發</b>（主線進祭壇備戰／裂隙進支線試煉）！</div>
      </div>
      <button class="btn-chunky" id="btnCloseMap" style="background:#5C3A33;padding:7px 18px;">進入星界祭壇 [ESC]</button>
    </div>
    ${bannerNote ? `<div class="map-banner-toast">${UI_ICONS.map(15)}<span>${bannerNote}</span></div>` : ''}
    <div class="map-stage">
      <img class="map-bg-img" src="./assets/bg/world_map.jpg" alt="World Map" />
      ${routeSvg}
      ${mainNodesHtml}
      ${sideNodesHtml}
    </div>
    <div class="map-detail-bar" id="mapDetailBar">${buildDetailHtml(activeKey)}</div>
  `;
  modal.classList.add('show');

  const closeMapAndEnterPrep = () => {
    modal.classList.remove('show');
    onEnterWavePrep();
    renderAll();
  };

  const bindDetailActions = () => {
    const mapActBtn = document.getElementById('btnMapAction');
    if (mapActBtn) mapActBtn.onclick = () => { sfx.playDrop(); closeMapAndEnterPrep(); };
    const enterBrBtn = document.getElementById('btnMapEnterBranch');
    if (enterBrBtn) {
      enterBrBtn.onclick = () => {
        if (!showRift) return;
        const br = DATA.sideBranches.find(x => x.id === enterBrBtn.dataset.brid);
        if (!br) return;
        if (!state.unlockedRealms.has(br.realm)) { sfx.playReject(); showToast('尚未踏足該神域！推進主線波次後解鎖。'); return; }
        if (state.completedBranchesThisRun.has(br.id)) { sfx.playReject(); showToast('本局已完成此支線裂隙！'); return; }
        card.classList.remove('wide');
        openSideBranchChapter(br);
      };
    }
  };
  const setPreview = (key) => {
    card.querySelectorAll('[data-mnode]').forEach(n => n.classList.toggle('selected', n.dataset.mnode === key));
    const bar = document.getElementById('mapDetailBar');
    if (bar) { bar.innerHTML = buildDetailHtml(key); bindDetailActions(); }
  };

  renderTutGuideBar();
  document.getElementById('btnCloseMap').onclick = closeMapAndEnterPrep;
  bindDetailActions();

  card.querySelectorAll('[data-mnode]').forEach(el => {
    el.addEventListener('mouseenter', () => {
      setPreview(el.dataset.mnode);
    });
    el.onclick = () => {
      const key = el.dataset.mnode;
      if (key === `wave_${state.waveIndex}`) {
        sfx.playDrop();
        closeMapAndEnterPrep();
        return;
      }
      if (key.startsWith('br_')) {
        if (!showRift) {
          setPreview(key);
          showToast('支線裂隙將於教學局 Wave 3 解鎖（跳過教學或第 2 局起開局全開）！');
          return;
        }
        const br = DATA.sideBranches.find(x => x.id === key.replace('br_', ''));
        if (br && state.unlockedRealms.has(br.realm) && !state.completedBranchesThisRun.has(br.id)) {
          sfx.playDrop();
          card.classList.remove('wide');
          openSideBranchChapter(br);
          return;
        }
      }
      setPreview(key);
    };
  });
}

// ============================================================================
// FIGMA SCREEN 09: PANTHEON CODEX (Clearly separates Relics / Equips / Altar Tiles!)
// ============================================================================
function showCodexModal(activeTab = 'gods', fromTitle = false) {
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.add('wide');

  const tabs = [
    ['gods', `可招募神明與英雄 (${DATA.units.filter(u => !u.isRelicTile).length})`],
    ['relics', `全局遺物 (${DATA.spoils.filter(s => s.kind === 'global_relic').length + DATA.sideBranches.length})`],
    ['equips', `單位裝備與刻印 (${DATA.spoils.filter(s => s.kind === 'engrave').length})`],
    ['altar_tiles', `祭壇神器格 (${DATA.units.filter(u => u.isRelicTile).length})`],
    ['fates', `跨神系宿命彩蛋 (${DATA.fates.length})`],
  ];

  const explainMap = {
    gods: '<b>【神明與英雄】</b>放進 5×5 星界祭壇作戰，按 [R] 旋轉空間導流方向；T1 凡人單標籤、T2–T5 主神雙標籤，3 隻相同自動三合一升星！',
    relics: '<b>【全局遺物】不佔祭壇格子、不佔人口上限！</b>類似《殺戮尖塔》遺物，獲得後常駐左側遺物欄，直接改寫全隊體質或金幣經濟規則。',
    equips: '<b>【單位裝備武器與格子刻印】不佔格子、不佔人口！</b>從戰利品取得後進入「待裝刻印背包」，點選單一戰鬥神明穿上強化（售出該神明時自動退還背包，永不浪費！）。',
    altar_tiles: '<b>【神器祭壇格（發電機建築）】直接佔 1 格 5×5 祭壇！</b>本身 0 攻擊力、不吃裝備刻印，但擁有超強四向導流箭頭且吃「鍛造」神職倍增，是連通四周主力的核心樞紐！',
    fates: '<b>【跨神系宿命彩蛋】</b>將神話中有歷史淵源的跨陣營神明同時（或相鄰）擺上祭壇，立即解鎖隱藏金色強效被動！',
  };

  let bodyHtml = '';
  if (activeTab === 'gods' || activeTab === 'altar_tiles') {
    const list = DATA.units.filter(u => activeTab === 'altar_tiles' ? u.isRelicTile : !u.isRelicTile);
    bodyHtml = `<div class="codex-grid">${list.map(u => {
      const tm = TIER_META[u.tier || 1];
      const dStr = u.domains.map(id => {
        const dd = DATA.domains.find(x => x.id === id);
        return `<span class="syn-badge" style="background:${dd.color};font-size:9.5px;padding:1px 5px;">${dd.name}</span>`;
      }).join(' ');
      return `
        <div class="codex-item" style="border-color:${tm.color}">
          <img src="${getPortraitUrl(u.id)}" alt="${u.name}" />
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b style="color:#FFD43B;font-size:14px;">${u.name}</b>
              <span style="font-size:10px;font-weight:900;color:${tm.color};">${tm.label} · ${u.cost}G</span>
            </div>
            <div style="font-size:10.5px;color:${PANTHEON_COLORS[u.pantheon]};font-weight:800;margin:2px 0;">${u.pantheonName} ${dStr}</div>
            <div style="font-size:11px;color:#38D9A9;line-height:1.35;">${u.abilityDesc}</div>
            <div style="font-size:10.5px;color:#DFC9B8;margin-top:3px;">導流：${formatConduitDesc(u, 0)}</div>
          </div>
        </div>
      `;
    }).join('')}</div>`;
  } else if (activeTab === 'relics') {
    const list = [
      ...DATA.spoils.filter(s => s.kind === 'global_relic'),
      ...DATA.sideBranches.map(b => b.rewardRelic).filter(Boolean),
    ];
    bodyHtml = `<div class="codex-grid">${list.map(r => `
      <div class="codex-item" style="border-color:${r.color};align-items:center;gap:10px;">
        <div class="item-ico-badge" style="border-color:${r.color};">${getItemIcon(r.id, r.color, 30)}</div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:6px;">
            <b style="color:#FFD43B;font-size:14.5px;">${r.name}</b>
            <span class="syn-badge" style="background:${r.color}">${r.tag}</span>
          </div>
          <div style="font-size:11.5px;color:#FFF5EA;line-height:1.45;margin-top:4px;">${r.desc}</div>
        </div>
      </div>
    `).join('')}</div>`;
  } else if (activeTab === 'equips') {
    const list = DATA.spoils.filter(s => s.kind === 'engrave');
    bodyHtml = `<div class="codex-grid">${list.map(e => `
      <div class="codex-item" style="border-color:${e.color};align-items:center;gap:10px;">
        <div class="item-ico-badge" style="border-color:${e.color};">${getItemIcon(e.id, e.color, 30)}</div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:6px;">
            <b style="color:#FFD43B;font-size:14.5px;">${e.name}</b>
            <span class="syn-badge" style="background:${e.color}">${e.tag}</span>
          </div>
          <div style="font-size:11.5px;color:#FFF5EA;line-height:1.45;margin-top:4px;">${e.desc}</div>
        </div>
      </div>
    `).join('')}</div>`;
  } else {
    bodyHtml = `<div class="codex-grid">${DATA.fates.map(f => {
      const reqNames = f.require.map(id => DATA.unitsById[id]?.name || id).join(' ＋ ');
      return `
        <div class="codex-item" style="border-color:#F59F00;flex-direction:column;gap:5px;">
          <b style="color:#FFD43B;font-size:15px;">★ ${f.name}</b>
          <div style="font-size:11px;color:#38D9A9;font-weight:900;">配方：${reqNames}${f.requireAdjacent ? '（須相鄰）' : '（同場即可）'}</div>
          <div style="font-size:12px;color:#FFF5EA;line-height:1.45;">${f.desc}</div>
        </div>
      `;
    }).join('')}</div>`;
  }

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <h2 style="color:#FFD43B;margin:0;">❖ 萬神圖鑑（本體 100% 無鎖全收錄）</h2>
      <button class="btn-chunky" id="btnCloseCodex" style="background:#5C3A33;padding:7px 18px;">關閉 [ESC]</button>
    </div>
    <div class="codex-tabs">
      ${tabs.map(([id, lbl]) => `<button class="codex-tab ${id === activeTab ? 'active' : ''}" data-ctab="${id}">${lbl}</button>`).join('')}
    </div>
    <div class="codex-explain">${explainMap[activeTab]}</div>
    ${bodyHtml}
  `;
  modal.classList.add('show');
  renderTutGuideBar();
  document.getElementById('btnCloseCodex').onclick = () => {
    modal.classList.remove('show');
    if (fromTitle) document.getElementById('titleScreen').classList.add('show');
    renderTutGuideBar();
  };
  card.querySelectorAll('[data-ctab]').forEach(btn => {
    btn.onclick = () => showCodexModal(btn.dataset.ctab, fromTitle);
  });
}

function formatConduitSummaryHtml(report) {
  if (!report || (report.linkCount === 0 && report.bonusDmg === 0 && report.bonusShield === 0 && report.bonusHp === 0)) {
    return `<div class="conduit-report-pill muted">本戰未觸發空間導流（提示：按 [R] 旋轉箭頭對準隊友即可疊加增幅！）</div>`;
  }
  const bits = [];
  if (report.bonusDmg > 0) {
    const pct = report.dmgSharePct > 0 ? `（佔全隊輸出 ${report.dmgSharePct}%）` : '';
    bits.push(`額外增傷 <b style="color:#FFD43B;">+${report.bonusDmg}</b>${pct}`);
  }
  if (report.bonusShield > 0) {
    const pct = report.shieldBoostPct > 0 ? `（全隊坦度 +${report.shieldBoostPct}%）` : '';
    bits.push(`導流護盾 <b style="color:#74C0FC;">+${report.bonusShield}</b>${pct}`);
  }
  if (report.bonusHp > 0) {
    const pct = report.hpBoostPct > 0 ? `（全隊血量 +${report.hpBoostPct}%）` : '';
    bits.push(`導流生命 <b style="color:#51CF66;">+${report.bonusHp}</b>${pct}`);
  }
  if (bits.length === 0) {
    bits.push(`已串聯 <b style="color:#38D9A9;">${report.buffedAlliesCount || 1} 名隊友</b>提供空間增益`);
  }
  const hubDetail = report.topHubSummary ? `（${report.topHubSummary}）` : '';
  const hub = report.topHubName ? ` ｜ 最佳樞紐：<b style="color:#38D9A9;">${report.topHubName}</b>${hubDetail}` : '';
  const linkTag = report.linkCount > 0 ? `（${report.linkCount} 條連線生效）` : '';
  return `<div class="conduit-report-pill">★ 空間導流${linkTag}：${bits.join(' · ')}${hub}</div>`;
}

function showSpoilsChoiceModal(waveDef, goldSummaryText, conduitReport = null) {
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  // Exclude already-owned unique global relics + unbiased Fisher-Yates shuffle!
  const ownedRelicIds = new Set(state.globalRelics.map(r => r.id));
  const candidates = DATA.spoils.filter(s => s.kind !== 'global_relic' || !ownedRelicIds.has(s.id));
  const pool = fisherYatesShuffle(candidates).slice(0, 3);
  const nextWave = DATA.waves[state.waveIndex] || DATA.waves[DATA.waves.length - 1];

  const showLegend = isTutRunActive() && state.waveIndex <= 2;
  const spoilsLegendHtml = showLegend ? `
    <div class="spoils-legend">
      <span><b style="color:#FFD43B;">全局遺物</b>：常駐全隊被動、不佔格子</span>
      <span><b style="color:#FF922B;">單位刻印</b>：裝備給單一戰鬥神明，售出退還</span>
      <span><b style="color:#38D9A9;">複製器</b>：複製場上任一神明 1★ 分身加速升星</span>
    </div>` : '';

  card.innerHTML = `
    <div style="color:#40C057;font-weight:900;font-size:13px;">WAVE CLEARED · ${goldSummaryText}（祭壇升級費 -2G！）</div>
    <h2 style="color:#FFD43B;margin:6px 0 4px;">戰利品三選一（遺物 / 可指派刻印 / 複製器）</h2>
    <div style="font-size:12px;color:#DFC9B8;">下一站：<b>${nextWave.act} — ${nextWave.title}</b></div>
    ${conduitReport ? formatConduitSummaryHtml(conduitReport) : ''}
    ${spoilsLegendHtml}
    <div class="spoils-grid">
      ${pool.map((sp, i) => `
        <div class="spoil-card" data-sp="${i}" style="border-color:${sp.color}">
          <div>
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
              <div class="item-ico-badge" style="border-color:${sp.color};">${getItemIcon(sp.id, sp.color, 30)}</div>
              <div>
                <span class="syn-badge" style="background:${sp.color}">${sp.tag}</span>
                <div style="font-weight:900;font-size:15.5px;color:#FFF;margin-top:4px;">${sp.name}</div>
              </div>
            </div>
            <div style="font-size:12px;color:#DFC9B8;line-height:1.5;">${sp.desc}</div>
          </div>
          <div class="shop-buy-bar" style="background:${sp.color}">選擇此戰利品</div>
        </div>
      `).join('')}
    </div>
  `;
  modal.classList.add('show');
  card.querySelectorAll('[data-sp]').forEach(el => {
    el.onclick = () => {
      const sp = pool[Number(el.dataset.sp)];
      modal.classList.remove('show');
      applySpoil(sp);
      const mapBanner = rebuildRealmsForWave(state.waveIndex, true);
      const wasFrozen = state.shopFrozen;
      state.shopFrozen = false;
      if (!wasFrozen) rollShop(true);
      else renderAll();
      // Advance directly to World Map unless player needs to click a god to equip an Engraving first!
      if (sp.kind !== 'engrave') {
        const extraMapMsg = (isTutRunActive() && state.waveIndex >= 2 && !state.tutAnnounced.has('side_rift'))
          ? (() => { state.tutAnnounced.add('side_rift'); return `${mapBanner ? mapBanner + ' ｜ ' : ''}支線裂隙已解鎖：可單擊紫色／金色裂隙額外拿遺物與援軍！`; })()
          : mapBanner;
        showCampaignMap(null, extraMapMsg);
      } else {
        onEnterWavePrep();
        if (mapBanner) showToast(`${mapBanner}（裝完刻印後按 [星圖] 可選路線！）`, true);
      }
    };
  });
}

function applySpoil(sp) {
  sfx.playMerge();
  if (sp.kind === 'global_relic') {
    state.globalRelics.push(sp);
    if (sp.grantGold) state.gold += sp.grantGold;
    if (sp.healPlayer) { state.maxHp += sp.healPlayer; state.hp += sp.healPlayer; }
    if (sp.addCorruption) state.corruption = Math.min(100, state.corruption + sp.addCorruption);
    showToast(`✦ 獲得全局遺物：【${sp.name}】！`, true);
  } else if (sp.kind === 'engrave') {
    // Enter safe Targeting Mode instead of blind-slapping onto selectedCell/Relic!
    state.engraveBag.push(sp);
    state.targeting = { type: 'engrave', bagIndex: state.engraveBag.length - 1 };
    showToast(`✦ 獲得【${sp.name}】！請點選祭壇或備戰席的戰鬥神明裝備（ESC 暫存背包）`, true);
  } else if (sp.kind === 'consumable') {
    if (sp.grantDuplicators) state.duplicators += sp.grantDuplicators;
    if (sp.grantGold) state.gold += sp.grantGold;
    showToast(`★ 獲得【星界複製器 ×${sp.grantDuplicators || 1}】與 +${sp.grantGold || 0}G！`, true);
  }
}

// ============================================================================
// REAL-TIME BATTLE + REACTIVE BOSS BANTER + THROTTLED HUD
// ============================================================================
function buildReactiveBanter(waveDef, boardState) {
  if (!waveDef.isBoss) {
    if (state.corruption >= 70) return `深淵低語迴盪：「侵蝕已達 ${state.corruption}%……連你的神明都在渴求鮮血與瘋狂！」`;
    return waveDef.banter || `${waveDef.act} — ${waveDef.title}`;
  }
  const ids = new Set(boardState.computedUnits.map(u => u.def.id));
  if (state.corruption >= 70) {
    return '克蘇魯低語：「聽見你血管裡的潮聲了嗎？你以為在反抗我，其實正一步步成為新的拉萊耶！」';
  }
  const named = [];
  if (ids.has('herald_vessel')) named.push('我親手捏出的空殼');
  if (ids.has('zeus')) named.push('宙斯的雷電');
  if (ids.has('odin') || ids.has('thor')) named.push('阿斯加德的雷與長槍');
  if (ids.has('ra') || ids.has('anubis')) named.push('杜阿特的烈日與天平');
  if (ids.has('hades')) named.push('冥王的死氣');
  if (named.length > 0) {
    return `克蘇魯低語：「${named.join('、')}？在拉萊耶的夢裡，你們全都是待吞的餘燼——回到深淵吧，叛徒！」`;
  }
  return waveDef.banter;
}

let battleTutState = null;

function setBattleTutPill(text, mode = '') {
  const pill = document.getElementById('battleTutPill');
  if (!pill) return;
  if (!text) {
    pill.className = 'battle-tut-pill';
    pill.textContent = '';
    return;
  }
  pill.textContent = text;
  pill.className = `battle-tut-pill show ${mode}`;
}

function triggerPlayerSnap() {
  const eng = state.battleEngine;
  if (!eng || eng.finished) return;
  if (eng.triggerVesselSnap()) {
    state.usedSpaceThisRun = true;
    const av = AVATARS.find(a => a.id === state.avatarId) || AVATARS[0];
    if (battleTutState?.active) {
      battleTutState.used = true;
      battleTutState.hitHideAt = eng.time + 2.6;
      setBattleTutPill(`★ 星使干預命中！【${av.snapName}】爆發生效！`, 'hit');
    }
  }
}

function startBattle(customWave = null, onCustomWin = null, isSideBranch = false) {
  if (state.battleEngine || state.battleFinishTimer) return; // Strict re-entry guard!
  const boardState = getCurrentBoardState();
  if (!boardState.computedUnits.some(u => !u.def.isRelicTile)) {
    sfx.playReject();
    showToast('請至少部署 1 位可戰鬥神明再開戰！');
    return;
  }

  state.targeting = null;
  const isTutorialWave1 = isTutRunActive() && state.waveIndex === 0 && !isSideBranch;
  if (isTutorialWave1) {
    state.tutStep = 'wave1_done';
    // Spec C: Tutorial Wave 1 defaults strictly to 1x speed (no auto speedup)
    state.battleSpeed = 1;
    document.getElementById('btnSpeed').textContent = '倍速：1x [X]';
  }
  battleTutState = isTutorialWave1
    ? { active: true, prompted: false, reminded: false, readyAt: -1, used: false, hitHideAt: -1 }
    : null;
  setBattleTutPill('');

  document.getElementById('tutGuideBar').classList.remove('show');
  document.getElementById('sandboxBar').classList.remove('show');
  const waveDef = customWave || DATA.waves[state.waveIndex];
  const banterLine = buildReactiveBanter(waveDef, boardState);
  const engine = new BattleEngine({
    boardState,
    waveDef,
    zodiacsDef: DATA.zodiacs,
    corruption: state.corruption,
    avatarId: state.avatarId,
    banterOverride: banterLine,
    tutorialSnapBoost: isTutorialWave1,
  });

  state.battleEngine = engine;
  state.lastHudSnapshot = { zodiac: -2, logLen: -1, dpsKey: '' };
  renderer.reset();
  renderer.primeCoords(engine);

  document.getElementById('battleOverlay').classList.add('show');
  document.getElementById('bossBanterBar').textContent = banterLine;
  updateBattleHud(engine, true);

  let lastTs = performance.now();
  let outroTimer = 0;
  const loop = (now) => {
    if (state.battleEngine !== engine) return;
    const rawDt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    if (!engine.finished) {
      const simDt = rawDt * state.battleSpeed;
      engine.step(simDt * renderer.getTimeScale());
      renderer.ingestFx(engine.consumeFx(), engine, sfx);
      renderer.render(engine, simDt);
      updateBattleHud(engine, false);
      if (engine.finished) outroTimer = 0.42; // Silky 60fps outro coast — ZERO frozen hitch!
    } else {
      outroTimer -= rawDt;
      renderer.render(engine, rawDt);
      if (outroTimer <= 0) {
        finishBattle(engine, waveDef, onCustomWin, isSideBranch);
        return;
      }
    }
    state.rafId = requestAnimationFrame(loop);
  };
  state.rafId = requestAnimationFrame(loop);
}

// Diff-checked Battle HUD updates (ZERO 60fps DOM thrashing — battleLog stays scrollable!)
function updateBattleHud(engine, force = false) {
  const snap = state.lastHudSnapshot;

  if (force || snap.zodiac !== engine.zodiacIndex) {
    snap.zodiac = engine.zodiacIndex;
    document.getElementById('zodiacRibbon').innerHTML = DATA.zodiacs.map((z, i) => `
      <div class="zodiac-item ${i === engine.zodiacIndex ? 'active' : ''}">
        ${z.name}${i === engine.zodiacIndex ? ` · ${z.effect}` : ''}
      </div>
    `).join('');
  }

  const totalDmg = Math.max(1, engine.allies.reduce((s, a) => s + a.damageDealt, 0));
  const sorted = [...engine.allies].filter(a => !a.def.isRelicTile).sort((a, b) => b.damageDealt - a.damageDealt).slice(0, 5);
  const cRep = engine.getConduitReport();
  const dpsKey = `${sorted.map(a => `${a.uid}:${a.damageDealt}`).join('|')}|C:${cRep.bonusDmg}:${cRep.bonusShield}:${cRep.bonusHp}`;
  if (force || snap.dpsKey !== dpsKey) {
    snap.dpsKey = dpsKey;
    const liveBits = [];
    if (cRep.bonusDmg > 0) liveBits.push(`增傷 <b style="color:#FFD43B;">+${cRep.bonusDmg}</b>${cRep.dmgSharePct > 0 ? ` (${cRep.dmgSharePct}%)` : ''}`);
    if (cRep.bonusShield > 0) liveBits.push(`護盾 <b style="color:#74C0FC;">+${cRep.bonusShield}</b>${cRep.shieldBoostPct > 0 ? ` (+${cRep.shieldBoostPct}%)` : ''}`);
    if (cRep.bonusHp > 0) liveBits.push(`生命 <b style="color:#51CF66;">+${cRep.bonusHp}</b>${cRep.hpBoostPct > 0 ? ` (+${cRep.hpBoostPct}%)` : ''}`);
    const liveSummary = cRep.linkCount === 0 && liveBits.length === 0
      ? `<div style="color:#A68F85;">尚未連線（整軍按 [R] 旋轉）</div>`
      : `<div style="color:#FFF5EA;">${liveBits.length > 0 ? liveBits.join(' · ') : `已串聯 ${cRep.buffedAlliesCount || 1} 員提供空間增益`}</div>`;
    const conduitLiveHtml = `
      <div style="margin-top:4px;padding:6px 8px;background:#241515;border:2px solid #5C3A33;border-radius:8px;font-size:11px;line-height:1.45;">
        <div style="color:#FFD43B;font-weight:900;">★ 空間導流（${cRep.linkCount} 條連線）</div>
        ${liveSummary}
        ${cRep.topHubName ? `<div style="color:#38D9A9;font-size:10.5px;">最佳樞紐：${cRep.topHubName}</div>` : ''}
      </div>
    `;
    document.getElementById('dpsList').innerHTML = sorted.map(a => {
      const pct = Math.round((a.damageDealt / totalDmg) * 100);
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;">
            <span>${a.def.name}</span><span style="color:#FFD43B">${a.damageDealt} (${pct}%)</span>
          </div>
          <div style="height:8px;background:#1B1011;border:2px solid #140B0C;border-radius:4px;overflow:hidden;">
            <div style="height:100%;width:${pct}%;background:${PANTHEON_COLORS[a.def.pantheon]}"></div>
          </div>
        </div>
      `;
    }).join('') + conduitLiveHtml;
  }

  if (force || snap.logLen !== engine.log.length) {
    snap.logLen = engine.log.length;
    document.getElementById('battleLog').innerHTML = engine.log.slice(0, 12).map(l => `<div>• ${l}</div>`).join('');
  }

  document.getElementById('battleTimer').textContent = `${engine.time.toFixed(1)}s`;
  const av = AVATARS.find(a => a.id === state.avatarId) || AVATARS[0];
  const snapBtn = document.getElementById('btnSnap');
  const snapFill = document.getElementById('snapFill');
  const snapLabel = document.getElementById('snapLabel');
  snapFill.style.width = `${Math.floor(engine.snapEnergy)}%`;

  const tutSnapPromptActive = !!(battleTutState?.active && engine.snapReady && !battleTutState.used);
  if (battleTutState?.active) {
    if (engine.snapReady && !battleTutState.used) {
      if (!battleTutState.prompted) {
        battleTutState.prompted = true;
        battleTutState.readyAt = engine.time;
        setBattleTutPill('★ 充能完畢！按 [SPACE] 施放星使干預！');
      } else if (!battleTutState.reminded && engine.time - battleTutState.readyAt >= 6.0) {
        battleTutState.reminded = true;
        setBattleTutPill('提醒：按鍵盤 [SPACE] 或點下方發光按鈕，立刻釋放星使干預！');
      }
    } else if (battleTutState.used && battleTutState.hitHideAt > 0 && engine.time >= battleTutState.hitHideAt) {
      battleTutState.hitHideAt = -1;
      setBattleTutPill('');
    }
  }

  if (engine.snapReady) {
    snapBtn.className = `snap-btn ready ${tutSnapPromptActive ? 'tut-highlight' : ''}`;
    snapLabel.textContent = engine.bossTelegraphTimer > 0
      ? `★ 立刻按 [SPACE] 打斷克蘇魯大招！`
      : `★ 星使干預：【${av.snapName}】 [SPACE · 就緒!]`;
  } else {
    snapBtn.className = 'snap-btn';
    snapLabel.textContent = `星使干預：【${av.snapName}】 [SPACE] (${Math.floor(engine.snapEnergy)}%)`;
  }
}

function finishBattle(engine, waveDef, onCustomWin = null, isSideBranch = false) {
  stopBattle();
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');

  if (engine.winner === 'player') {
    sfx.playVictory();
    if (onCustomWin) {
      state.gold += waveDef.rewardGold;
      onCustomWin();
      return;
    }

    // Main Wave Economy: Base + Interest + Win Streak + Economy Relics!
    state.winStreak++;
    const interest = getInterestPreview();
    const streakGold = state.winStreak >= 3 ? 4 : state.winStreak === 2 ? 2 : 0;
    const relicGold = state.globalRelics.reduce((s, r) => s + (r.goldPerWin || 0), 0);
    const totalGold = waveDef.rewardGold + interest + streakGold + relicGold;
    state.gold += totalGold;
    state.upgradeDiscount += 2;
    const goldBreakdown = `+${totalGold}G (獎金${waveDef.rewardGold}${interest ? `+息${interest}` : ''}${streakGold ? `+連勝${streakGold}` : ''}${relicGold ? `+遺物${relicGold}` : ''})`;

    const isFinal = state.waveIndex >= DATA.waves.length - 1;
    if (isFinal) {
      state.runStarted = false;
      clearActiveRunSave();
      const tutJustFinished = isTutRunActive();
      if (tutJustFinished) markTutorialCompleted(false);
      const mvp = [...engine.allies].filter(a => !a.def.isRelicTile).sort((a, b) => b.damageDealt - a.damageDealt)[0];
      const ending = state.corruption >= 70
        ? { tag: '深淵狂化結局', color: '#20C997', text: '克蘇魯倒下了——而深海的觸鬚正從你的祭壇重新生長。你殺死了舊主，卻成了諸神下一個恐懼的夢魘。' }
        : state.corruption <= 30
        ? { tag: '清明神性結局', color: '#FFD43B', text: '拉萊耶沉入死寂。你熄滅了體內最後一絲深淵餘燼——但星海彼端，盲目痴愚之源阿撒托斯的笛聲仍未停止（Act IV・待啟）。' }
        : { tag: '裂界裁決結局', color: '#9775FA', text: '眾神的神力在你胸口達成危險的平衡。你不屬於奧林匹斯，也不再屬於深淵——你是萬界收斂唯一的裁決者。' };

      card.innerHTML = `
        <div style="text-align:center;">
          <div style="font-size:12px;font-weight:900;color:${ending.color};letter-spacing:2px;">${ending.tag} · VICTORY</div>
          <h1 style="color:#FFD43B;margin:6px 0;">逆弒成功：拉萊耶已沉默！</h1>
          <p style="color:#FFF5EA;font-size:13.5px;line-height:1.65;max-width:640px;margin:0 auto 14px;">${ending.text}</p>
          ${tutJustFinished ? '<div style="color:#38D9A9;font-weight:900;font-size:13px;margin-bottom:10px;">★ 全部系統已解鎖，下一局自由構築！</div>' : ''}
          <div class="stat-strip" style="margin-bottom:10px;">
            <span style="color:#FFD43B">MVP：${mvp ? `${mvp.def.name} (${mvp.damageDealt}傷)` : '-'}</span>
            <span style="color:#FF8787">最高單擊：${engine.maxSingleHit}</span>
            <span style="color:#38D9A9">最終侵蝕：${state.corruption}%</span>
            <span style="color:#74C0FC">祭壇 Lv.${state.altarLevel}</span>
          </div>
          ${formatConduitSummaryHtml(engine.getConduitReport())}
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button class="btn-chunky" id="btnOk" style="background:linear-gradient(180deg,#FFD43B,#E8590C);color:#140B0C;padding:12px 30px;font-size:16px;">開啟新輪迴（換化身挑戰新流派！）</button>
            <button class="btn-chunky" id="btnCopyRunData" style="background:#3B251D;border-color:#38D9A9;color:#38D9A9;padding:10px 18px;font-size:13.5px;">複製本局數據 (JSON)</button>
            ${getFeedbackFormUrl() ? '<button class="btn-chunky" id="btnResultFeedback" style="background:#2B8A3E;padding:10px 18px;font-size:13.5px;">✎ 提供意見</button>' : ''}
          </div>
        </div>
      `;
      modal.classList.add('show');
      document.getElementById('btnOk').onclick = () => { modal.classList.remove('show'); showStoryPrologue(); };
      const copyBtn = document.getElementById('btnCopyRunData');
      if (copyBtn) copyBtn.onclick = () => copyRunExportJson('victory', copyBtn);
      const fbBtn = document.getElementById('btnResultFeedback');
      if (fbBtn) fbBtn.onclick = openFeedbackForm;
    } else {
      state.waveIndex++;
      showSpoilsChoiceModal(waveDef, goldBreakdown, engine.getConduitReport());
    }
  } else {
    sfx.playDefeat();
    state.winStreak = 0; // Reset win streak, NO interest on defeat!
    state.hp = Math.max(0, state.hp - 15);
    let consolationNote = '';
    if (!isSideBranch && state.consolationClaimedWave !== state.waveIndex) {
      state.consolationClaimedWave = state.waveIndex;
      state.gold += 4;
      if (!state.shopFrozen) {
        consolationNote = '（獲得 4G 整軍慰問金與 1 次免費刷新）';
        rollShop(true);
      } else {
        consolationNote = '（獲得 4G 整軍慰問金，並已保留凍結商店）';
        renderAll();
      }
    } else {
      renderAll();
    }
    const dead = state.hp <= 0;
    if (dead) {
      state.runStarted = false;
      clearActiveRunSave();
    }
    const tutJustFinished = dead && isTutRunActive();
    if (tutJustFinished) markTutorialCompleted(false);
    const taunt = waveDef.isBoss
      ? '克蘇魯冷笑：「殘次品終究會回到深海的夢裡。但普羅米修斯的火星……為何還不熄滅？」'
      : `${waveDef.title} 擊潰了你的陣線——調整前排站位、按 [R] 重排空間導流或升級祭壇再戰！`;

    card.innerHTML = `
      <div style="text-align:center;">
        <h2 style="color:#FF8787;margin:8px 0;">${dead ? '星使容器碎裂' : '陣線潰敗 (-15 生命)'}</h2>
        <p style="color:#FFF5EA;font-size:13.5px;line-height:1.6;">${taunt}</p>
        ${formatConduitSummaryHtml(engine.getConduitReport())}
        ${tutJustFinished ? '<p style="color:#38D9A9;font-weight:900;font-size:13px;">★ 全部系統已解鎖，下一局自由構築！</p>' : ''}
        <p style="color:#DFC9B8;font-size:12px;">${consolationNote} 你的跨局支線進度皆已永久保留。</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
          <button class="btn-chunky" id="btnOk" style="background:#E03131;padding:10px 28px;font-size:15.5px;">${dead ? '重燃火種（選擇新化身）' : '返回祭壇整軍'}</button>
          <button class="btn-chunky" id="btnCopyRunData" style="background:#3B251D;border-color:#38D9A9;color:#38D9A9;padding:9px 16px;font-size:13px;">複製本局數據 (JSON)</button>
          ${getFeedbackFormUrl() ? '<button class="btn-chunky" id="btnResultFeedback" style="background:#2B8A3E;padding:9px 16px;font-size:13px;">✎ 提供意見</button>' : ''}
        </div>
      </div>
    `;
    modal.classList.add('show');
    document.getElementById('btnOk').onclick = () => {
      modal.classList.remove('show');
      if (dead) showStoryPrologue();
    };
    const copyBtn = document.getElementById('btnCopyRunData');
    if (copyBtn) copyBtn.onclick = () => copyRunExportJson(dead ? 'defeat_run' : 'defeat_wave', copyBtn);
    const fbBtn = document.getElementById('btnResultFeedback');
    if (fbBtn) fbBtn.onclick = openFeedbackForm;
  }
}

// ============================================================================
// TOOLTIPS, EVENT BINDINGS & FULL PC HOTKEYS
// ============================================================================
document.getElementById('goldBadge').addEventListener('mousemove', (e) => {
  if (!tutAllows('interest')) {
    showTooltip(`<div style="color:#FFD43B;font-weight:900;">神幣（${state.gold}G）</div><div style="margin-top:3px;">用於在下方商店招募神明、刷新商店或升級星界祭壇。</div>`, e);
    return;
  }
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">神殿利息機制</div><div style="margin-top:3px;">主線勝場時，每持有 10G 額外領 <b>+2G 利息</b>（上限 +6G，存滿 30G 吃滿！）。<br/>目前預估下場利息：<b>+${getInterestPreview()}G</b></div>`, e);
});
document.getElementById('goldBadge').addEventListener('mouseleave', hideTooltip);

const corrTooltipHtml = () => {
  if (!tutAllows('corr')) {
    return `<div style="color:#ADB5BD;font-weight:900;">深淵之血沉睡中</div><div style="margin-top:4px;">通過 Wave 1 抵達 Wave 2 後解鎖「深淵侵蝕調律」，可主動切換清明護盾流或高風險狂化流！</div>`;
  }
  const cur = state.corruption >= 70 ? '目前：【狂化】' : state.corruption > 30 ? '目前：【共鳴】' : '目前：【清明】';
  return `<div style="color:#38D9A9;font-weight:900;">深淵侵蝕調律條（${cur} ${state.corruption}%）</div>
    <div style="margin-top:4px;">• <b>0–30% 清明</b>：暴擊 +10%、護盾 +12%（穩健流）<br/>
    • <b>31–69% 共鳴</b>：全隊攻擊 +12%（均衡期）<br/>
    • <b>70–100% 狂化</b>：攻 +26%、速 +32%，但受傷害 +25%、盾療 -35%、每秒扣 3% 血！</div>
    <div style="margin-top:4px;color:#FFD43B;">點左側 <b>[淨化-]</b> 或右側 <b>[+獻祭]</b> 每次花費 <b>3G</b> 調整 ±15%。</div>`;
};
document.getElementById('corrBadge').addEventListener('mousemove', (e) => showTooltip(corrTooltipHtml(), e));
document.getElementById('corrBadge').addEventListener('mouseleave', hideTooltip);
document.getElementById('btnCorrDown').addEventListener('mousemove', (e) => showTooltip(
  `<div style="color:#51CF66;font-weight:900;">聖泉淨化（3G → 侵蝕 -15%）</div><div style="margin-top:3px;">壓低侵蝕至 <b>30% 以下</b>維持【清明】暴擊與聖盾加成，或解除狂化流血。</div>`, e
));
document.getElementById('btnCorrDown').addEventListener('mouseleave', hideTooltip);
document.getElementById('btnCorrUp').addEventListener('mousemove', (e) => showTooltip(
  `<div style="color:#B197FC;font-weight:900;">深淵獻祭（3G → 侵蝕 +15%）</div><div style="margin-top:3px;">主動推升侵蝕衝破 <b>70%【狂化】</b>觸發高攻高攻速玻璃大砲，並放大混沌神職與星使增幅！</div>`, e
));
document.getElementById('btnCorrUp').addEventListener('mouseleave', hideTooltip);

document.getElementById('avatarTag').addEventListener('mousemove', (e) => {
  const av = AVATARS.find(a => a.id === state.avatarId) || AVATARS[0];
  showTooltip(`<div style="color:${av.color};font-weight:900;">${av.name} · ${av.title}</div><div style="margin-top:4px;"><b>[SPACE] ${av.snapName}</b>：${av.snapDesc}</div>`, e);
});
document.getElementById('avatarTag').addEventListener('mouseleave', hideTooltip);

document.getElementById('btnUpgradeAltar').onclick = upgradeAltar;
document.getElementById('btnUpgradeAltar').addEventListener('mousemove', (e) => {
  if (state.altarLevel >= 5) return;
  const nxt = getAltarConfig(state.altarLevel + 1);
  const oddsStr = nxt.tierOdds.map((p, i) => p > 0 ? `T${i + 1}:${Math.round(p * 100)}%` : null).filter(Boolean).join(' / ');
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">升級至祭壇 Lv.${nxt.level} (${getUpgradeCost()}G)</div><div style="margin-top:4px;">• 部署上限提升至 <b>${nxt.deployCap} 隻</b><br/>• 開放祭壇空間：<b>${nxt.label}</b><br/>• 嚴格分桶神階機率：<b>${oddsStr}</b><br/>• 每贏一場主線升級費自動 -2G</div>`, e);
});
document.getElementById('btnUpgradeAltar').addEventListener('mouseleave', hideTooltip);

document.getElementById('btnEngraveBag').onclick = () => {
  if (state.engraveBag.length === 0) return;
  state.targeting = state.targeting?.type === 'engrave' ? null : { type: 'engrave', bagIndex: 0 };
  renderAll();
};
document.getElementById('btnEngraveBag').addEventListener('mousemove', (e) => {
  if (state.engraveBag.length === 0) return;
  const listHtml = state.engraveBag.map((sp, i) => `<div>${i + 1}. <b style="color:${sp.color}">${sp.name}</b> — ${sp.desc}</div>`).join('');
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">待裝備刻印背包 (${state.engraveBag.length})</div><div style="margin-top:4px;">${listHtml}</div>`, e);
});
document.getElementById('btnEngraveBag').addEventListener('mouseleave', hideTooltip);

document.getElementById('banishBadge').style.cursor = 'help';
document.getElementById('banishBadge').addEventListener('mousemove', (e) => {
  const names = [...state.banishedIds].map(id => DATA.unitsById[id]?.name || id);
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">本局已封印單位 (${names.length})</div><div style="margin-top:4px;">${names.length > 0 ? names.join('、') : '尚未封印任何單位（點擊商店卡右上「封」即可驅逐）'}</div>`, e);
});
document.getElementById('banishBadge').addEventListener('mouseleave', hideTooltip);

document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target !== document.getElementById('modalOverlay')) return;
  if (document.getElementById('btnCloseCodex')) { document.getElementById('btnCloseCodex').click(); return; }
  if (document.getElementById('btnCloseSettings')) { document.getElementById('btnCloseSettings').click(); return; }
  if (document.getElementById('btnCloseMap')) { document.getElementById('btnCloseMap').click(); return; }
  if (document.getElementById('btnCloseBr') || document.getElementById('btnBackBr') || document.getElementById('btnActOk')) {
    document.getElementById('modalOverlay').classList.remove('show');
    renderTutGuideBar();
  }
});
document.getElementById('btnTitleStart').onclick = () => { sfx.ensure(); showStoryPrologue(); };
document.getElementById('btnTitleContinue').onclick = () => { sfx.ensure(); document.getElementById('titleScreen').classList.remove('show'); renderTutGuideBar(); };
document.getElementById('btnTitleCodex').onclick = () => { sfx.ensure(); document.getElementById('titleScreen').classList.remove('show'); showCodexModal('gods', true); };
document.getElementById('btnTitleSettings').onclick = () => { sfx.ensure(); document.getElementById('titleScreen').classList.remove('show'); showSettingsModal(true); };
document.getElementById('btnTitleSkipTut').onclick = () => { sfx.ensure(); markTutorialCompleted(true, true); showStoryPrologue(); };
document.getElementById('btnTitleFeedback').onclick = openFeedbackForm;
document.getElementById('btnCodex').onclick = () => showCodexModal('gods', false);
document.getElementById('btnSettings').onclick = () => showSettingsModal(false);
document.getElementById('btnTitleMenu').onclick = showTitleScreen;
document.getElementById('btnDuplicator').onclick = () => {
  if (!tutAllows('duplicator')) return;
  if (isTutRunActive()) triggerUnlockHintOnce('dup', '星界複製器', '點選場上或備戰席任一 1★/2★ 單位，立刻複製 1★ 分身加速三合一升星！');
  if (state.duplicators <= 0) { sfx.playReject(); showToast('目前沒有星界複製器（可於戰利品三選一取得）'); return; }
  state.targeting = state.targeting?.type === 'duplicator' ? null : { type: 'duplicator' };
  renderAll();
};
document.getElementById('btnRefresh').onclick = () => rollShop(false);
document.getElementById('btnFreeze').onclick = () => {
  if (!tutAllows('freeze')) return;
  state.shopFrozen = !state.shopFrozen;
  renderAll();
};
document.getElementById('btnCorrUp').onclick = () => adjustCorruption(15);
document.getElementById('btnCorrDown').onclick = () => adjustCorruption(-15);
document.getElementById('btnFight').onclick = () => startBattle();
document.getElementById('btnMap').onclick = () => showCampaignMap();
document.getElementById('btnSandbox').onclick = () => {
  if (isPlaytestMode()) return;
  document.getElementById('sandboxBar').classList.toggle('show');
};
document.getElementById('btnAudio').onclick = () => { sfx.setMuted(!sfx.muted); if (!sfx.muted) sfx.ensure(); renderAll(); };
document.getElementById('btnSpeed').onclick = (e) => {
  state.battleSpeed = state.battleSpeed === 1 ? 2 : state.battleSpeed === 2 ? 3 : 1;
  e.target.textContent = `倍速：${state.battleSpeed}x [X]`;
};
document.getElementById('btnSnap').onclick = triggerPlayerSnap;

// Sandbox Tools (Wave Jumps Safely Contained Here!)
document.getElementById('sbGold').onclick = () => { state.gold += 50; sfx.playCoin(); renderAll(); };
document.getElementById('sbCorr').onclick = () => { state.corruption = Math.min(100, state.corruption + 25); renderAll(); };
document.getElementById('sbStar').onclick = () => {
  const s = state.selectedBench !== null ? state.bench[state.selectedBench] : (state.selectedCell ? state.grid[state.selectedCell[0]]?.[state.selectedCell[1]] : null);
  if (s && s.star < 3) { s.star++; sfx.playMerge(); renderAll(); }
};
const sandboxJump = (waveIdx) => {
  state.waveIndex = waveIdx;
  rebuildRealmsForWave(waveIdx, false);
  document.getElementById('sandboxBar').classList.remove('show');
  rollShop(true);
  onEnterWavePrep();
  renderAll();
};
document.getElementById('sbWave2').onclick = () => sandboxJump(1);
document.getElementById('sbWave3').onclick = () => sandboxJump(2);
document.getElementById('sbBoss').onclick = () => sandboxJump(DATA.waves.length - 1);
document.getElementById('sbResetTut').onclick = () => {
  document.getElementById('sandboxBar').classList.remove('show');
  resetTutorialState();
  initNewRun(state.avatarId);
  showToast('已重置教學狀態！直接進入 Run 1 星界祭壇 4 步引導。', true);
  renderAll();
};
document.getElementById('sbReset').onclick = () => {
  document.getElementById('sandboxBar').classList.remove('show');
  showStoryPrologue();
};

// Complete PC Hotkeys
window.addEventListener('keydown', (e) => {
  const titleOpen = document.getElementById('titleScreen').classList.contains('show');
  const modalOpen = document.getElementById('modalOverlay').classList.contains('show');
  const inBattle = !!state.battleEngine;

  if (titleOpen) return;

  if (inBattle) {
    if (e.code === 'Space' && !state.battleEngine.finished) { e.preventDefault(); triggerPlayerSnap(); }
    else if (e.code === 'KeyX') {
      state.battleSpeed = state.battleSpeed === 1 ? 2 : state.battleSpeed === 2 ? 3 : 1;
      document.getElementById('btnSpeed').textContent = `倍速：${state.battleSpeed}x [X]`;
    }
    return;
  }

  if (e.code === 'Escape') {
    if (state.targeting) { state.targeting = null; renderAll(); }
    else if (modalOpen && document.getElementById('btnCloseCodex')) document.getElementById('btnCloseCodex').click();
    else if (modalOpen && document.getElementById('btnCloseSettings')) document.getElementById('btnCloseSettings').click();
    else if (modalOpen && document.getElementById('btnCloseMap')) document.getElementById('btnCloseMap').click();
    else if (modalOpen && document.getElementById('btnCloseBr')) { document.getElementById('modalOverlay').classList.remove('show'); renderTutGuideBar(); }
    else if (modalOpen && document.getElementById('btnBackBr')) { document.getElementById('btnBackBr').click(); }
    return;
  }
  if (modalOpen) return;

  if (e.code === 'KeyR') rotateSelected();
  else if (e.code === 'KeyD') rollShop(false);
  else if (e.code === 'KeyF') { if (tutAllows('freeze')) { state.shopFrozen = !state.shopFrozen; renderAll(); } }
  else if (e.code === 'KeyU') upgradeAltar();
  else if (e.code === 'KeyS' || e.code === 'Delete') sellSelected();
  else if (e.code === 'Enter') startBattle();
  else if (e.key >= '1' && e.key <= '5') buyShopSlot(Number(e.key) - 1);
});

const versionLabel = isPlaytestMode() ? `${GAME_VERSION_TAG} · 外部試玩版` : GAME_VERSION_TAG;
document.title = `神蝕：逆弒拉萊耶 | PANTHEON ECLIPSE (${versionLabel})`;
const versionTagEl = document.getElementById('titleVersionTag');
if (versionTagEl) versionTagEl.textContent = versionLabel;
if (isPlaytestMode()) {
  const sbBtn = document.getElementById('btnSandbox');
  if (sbBtn) sbBtn.style.display = 'none';
}

loadData().then(() => {
  const prefs = loadGamePrefs();
  if ([1, 2, 3].includes(prefs.defaultBattleSpeed)) {
    state.battleSpeed = prefs.defaultBattleSpeed;
    document.getElementById('btnSpeed').textContent = `倍速：${state.battleSpeed}x [X]`;
  }
  if (!tryRestoreActiveRun()) {
    initNewRun('prometheus');
  }
  showTitleScreen();
}).catch((err) => {
  const hint = window.location.protocol === 'file:'
    ? '請勿直接雙擊 file:// 開啟，請雙擊「啟動遊戲_Windows.bat」或執行 node server.js 開啟 http://127.0.0.1:8080/'
    : (err?.message || String(err));
  if (window.__showCrashOverlay) window.__showCrashOverlay(hint);
});
