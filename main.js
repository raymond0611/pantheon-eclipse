// Pantheon Eclipse — Vertical Slice (Single-source version via engine/version.js)
// Implements:
// - 3-Choice Starting Avatars + Protagonist herald_vessel + Random 3 Altar Terrain Tiles + [R] 90° Rotation
// - Strict Tier-Bucket ShopPool (T1-T5, Zero Leaks), Temple Interest (+2G/10G max +6G), Win Streak, Anti-Exploit Economy
// - Targeting Mode for BOTH Duplicator (strict 1★) & Engraving Bag (zero blind-slap onto Relic tiles + refund on sell)
// - Bidirectional 5-Slot Bench Drag/Drop, Live Conduit Preview, Stat Breakdown, Full PC Hotkeys
// - Realm-Locked 2-Node Side Branches (Greek/Norse/Egypt) + Cross-Run Hades Progress + 3-Branch Corruption Endings

import * as Combat from './engine/combat.js';
const { GRID_SIZE, DIR_OFFSETS, getRotatedDirs, formatConduitDesc, isCellLocked, computeBoardState, BattleEngine } = Combat;
const applyEclipseWaveModifier = Combat.applyEclipseWaveModifier;
import { GAME_VERSION_TAG } from './engine/version.js';
import { IS_PLAYTEST_BUILD, FEEDBACK_FORM_URL } from './engine/config.js';
import { configureAltarLevels, getAltarConfig, rollStructuredShop } from './engine/shopPool.js';
import { getPortraitUrl, preloadAllPortraits } from './assets/portraits.js';
import { UI_ICONS, getDomainIcon, getItemIcon } from './assets/icons.js';
import { BattleCanvasRenderer } from './ui/battleCanvas.js';
import { sfx } from './ui/audio.js';
import { STORY_BEATS } from './data/storyBeats.js';
import {
  getLang, setLang, isEn, loadI18n, t, pick,
  locUnitName, locUnitPantheon, locUnitAbility, locUnitLore,
  locDomainName, locDomainDesc, locZodiac, locSpoil, locFate,
  locWave, locEnemyName, locAltarLabel, locTierLabel, locTerrain, locAvatar, locBranch, locShopBadge,
} from './engine/i18n.js';

const DIR_LABELS = { up: '↑上', down: '↓下', left: '←左', right: '→右' };
const DIR_LABELS_EN = { up: '↑Up', down: '↓Down', left: '←Left', right: '→Right' };
function getDirLabel(d) { return isEn() ? (DIR_LABELS_EN[d] || d) : (DIR_LABELS[d] || d); }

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
    starter: ['artemis', 'achilles', 'einherjar'],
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
    starter: ['medusa', 'heracles', 'mummy_guard'],
    startCorr: 35,
  },
];

const QUEST_STORAGE_KEY = 'pantheon_eclipse_side_quests_v2';
const TUT_STORAGE_KEY = 'pe_tutorial_completed_v1';
const LEGACY_TUT_STORAGE_KEY = 'tutorial_completed';
const META_STORAGE_KEY = 'pe_meta_stats_v1';
const SEEN_STORY_KEY = 'pe_seen_story_v1';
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
  battleHideZodiac: false,
  rafId: null,
  lastHudSnapshot: { zodiac: -1, logLen: -1, dpsKey: '' },
  // Task 002: Run 1 Progressive Unlock & 4-Step Guided Flow
  tutStep: 'done', // 'buy' | 'place' | 'rotate' | 'fight' | 'wave1_done' | 'done'
  tutAutoDeployedCell: null,
  tutUnlockHint: null, // { tag, text }
  tutWave2GoalAck: false,
  tutAnnounced: new Set(),
  cellDeltas: {}, // "r,c" -> "+75血" temporary pop on rotate
  // Task 004: Local-only Run Telemetry Export (Zero backend, zero PII)
  runStartTime: Date.now(),
  usedSpaceThisRun: false,
  tutorialSkippedThisRun: false,
  // v0.8.2: Eclipse +1 difficulty modifier & per-run duplicate 2/3 hint tracker
  eclipseLevel: 0,
  dupHintShownIds: new Set(),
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
      eclipseLevel: state.eclipseLevel || 0,
      dupHintShownIds: [...(state.dupHintShownIds || [])],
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
    state.eclipseLevel = Math.max(0, Number(d.eclipseLevel) || 0);
    state.dupHintShownIds = new Set(Array.isArray(d.dupHintShownIds) ? d.dupHintShownIds : []);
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
      lineup.push({ id: s.unitId, name: locUnitName(def) || s.unitId, star: s.star, pos: [r, c], rot: s.rot || 0 });
    }
  }
  return {
    version: GAME_VERSION_TAG,
    lang: getLang(),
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
    if (btnEl) btnEl.textContent = pick('✓ 已複製本局數據 (JSON)', '✓ Copied Run Data (JSON)');
    showToast(pick('★ 已複製本局數據 JSON 到剪貼簿（不含個人資料）！', '★ Run JSON copied to clipboard (no personal data)!'), true);
  } else {
    showToast(pick('無法存取剪貼簿，請手動允許瀏覽器剪貼簿權限。', 'Clipboard access denied—please allow clipboard permissions.'));
  }
}

function buildRunOneLiner(outcome) {
  const d = buildRunExportData(outcome);
  const mins = Math.floor(d.durationSec / 60);
  const secs = String(d.durationSec % 60).padStart(2, '0');
  const av = locAvatar(AVATARS.find(a => a.id === d.avatar) || AVATARS[0]);
  const outcomeTag = outcome === 'victory' ? 'VICTORY' : (outcome === 'defeat_run' ? 'DEFEAT' : 'RETRY');
  const teamStr = d.finalLineup.slice(0, 6).map(u => `${u.name}${'★'.repeat(u.star)}`).join(', ') || '-';
  return `Pantheon Eclipse ${d.version} [${d.lang.toUpperCase()}] | ${outcomeTag} (Wave ${d.waveReached}/4, ${mins}m${secs}s) | ${av.name} | Altar Lv.${d.altarLevel} | Corr ${d.corruption}% | [SPACE]: ${d.usedSpace ? 'Yes' : 'No'} | Team: ${teamStr}`;
}

async function copyRunOneLiner(outcome, btnEl = null) {
  const line = buildRunOneLiner(outcome);
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(line);
      copied = true;
    }
  } catch {}
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = line;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {}
  }
  if (copied) {
    if (btnEl) btnEl.textContent = pick('✓ 已複製單行戰報', '✓ Copied 1-Line Report');
    showToast(pick('★ 已複製單行戰報！可直接貼到留言或問卷。', '★ 1-Line Run Report copied! Ready to paste in comments or feedback.'), true);
  } else {
    showToast(pick('無法存取剪貼簿，請手動允許瀏覽器剪貼簿權限。', 'Clipboard access denied—please allow clipboard permissions.'));
  }
}

let cellDeltaTimer = null;

function isTutorialCompleted() {
  // Strictly use our exclusive namespaced key so shared itch.io (html-classic.itch.zone) localStorage NEVER skips our tutorial!
  try { return localStorage.getItem(TUT_STORAGE_KEY) === '1'; }
  catch { return false; }
}
function isTutRunActive() {
  return !isTutorialCompleted();
}
function isTutCtrlLocked() {
  return isTutRunActive() && state.waveIndex === 0 && ['buy', 'place', 'rotate'].includes(state.tutStep);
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
  if (announce) showToast(pick('★ 全部系統已解鎖，下一局自由構築！', '★ All systems unlocked—full freedom from now on!'), true);
  renderAll();
}
function resetTutorialState() {
  try {
    localStorage.removeItem(TUT_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TUT_STORAGE_KEY);
  } catch {}
  state.tutStep = 'buy';
  state.tutAutoDeployedCell = null;
  state.tutUnlockHint = null;
  state.tutWave2GoalAck = false;
  state.tutAnnounced = new Set();
}

// v0.7: Lightweight Cross-Run Meta Progress (Codex Collection + Cthulhu Slain + Endings Unlocked)
function loadMetaStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(META_STORAGE_KEY) || '{}');
    return {
      cthulhuKills: Number(raw.cthulhuKills) || 0,
      endings: Array.isArray(raw.endings) ? raw.endings : [],
      discovered: Array.isArray(raw.discovered) ? raw.discovered : [],
    };
  } catch {
    return { cthulhuKills: 0, endings: [], discovered: [] };
  }
}
function saveMetaStats(m) {
  try { localStorage.setItem(META_STORAGE_KEY, JSON.stringify(m)); } catch {}
}
function recordDiscoveredUnits(unitIds = []) {
  if (!unitIds.length) return;
  const m = loadMetaStats();
  const set = new Set(m.discovered);
  let changed = false;
  for (const id of unitIds) {
    if (id && !set.has(id)) { set.add(id); changed = true; }
  }
  if (changed) {
    m.discovered = Array.from(set);
    saveMetaStats(m);
  }
}
function recordRunVictoryMeta(endingKey) {
  const m = loadMetaStats();
  m.cthulhuKills += 1;
  if (endingKey && !m.endings.includes(endingKey)) m.endings.push(endingKey);
  saveMetaStats(m);
}

// v0.7.2: Hades-Style Compact Story Beats (First-encounter auto-show + 1-click Skip!)
function loadSeenStories() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_STORY_KEY) || '{}');
    return { skipAll: !!raw.skipAll, keys: Array.isArray(raw.keys) ? raw.keys : [] };
  } catch {
    return { skipAll: false, keys: [] };
  }
}
function saveSeenStories(s) {
  try { localStorage.setItem(SEEN_STORY_KEY, JSON.stringify(s)); } catch {}
}
function markStorySeen(key) {
  const s = loadSeenStories();
  if (key && !s.keys.includes(key)) { s.keys.push(key); saveSeenStories(s); }
}
function resetSeenStories() {
  try { localStorage.removeItem(SEEN_STORY_KEY); } catch {}
}
function showStoryBeatModal(beatKey, onDone, { forceShow = false, rewardHtml = '', ctaZh = '繼續', ctaEn = 'Continue' } = {}) {
  const beat = STORY_BEATS[beatKey];
  if (!beat) { if (onDone) onDone(); return; }
  const seen = loadSeenStories();
  if (!forceShow && (seen.skipAll || seen.keys.includes(beatKey))) {
    if (onDone) onDone();
    return;
  }
  markStorySeen(beatKey);
  hideToast();
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  const eyebrow = pick(beat.eyebrowZh, beat.eyebrowEn);
  const linesHtml = beat.lines.map((ln, idx) => {
    const isLatest = idx === beat.lines.length - 1;
    const isPlayer = isLatest;
    return `
    <div class="story-beat-line ${isPlayer ? 'player' : ''} ${isLatest ? 'active-speaker' : 'prev-speaker'}" style="--ln-i:${idx};--ln-color:${ln.color};">
      <img class="story-beat-portrait" src="${getPortraitUrl(ln.portrait)}" style="border-color:${ln.color};" />
      <div style="flex:1;">
        <div class="story-beat-speaker" style="color:${ln.color};">${pick(ln.speakerZh, ln.speakerEn)}</div>
        <div class="story-beat-text">${pick(ln.zh, ln.en)}</div>
      </div>
    </div>
  `;
  }).join('');
  modal.style.setProperty('--beat-accent', beat.accent || '#FFD43B');
  card.innerHTML = `
    <div class="story-beat-wrap" style="--beat-accent:${beat.accent || '#FFD43B'};">
      <div class="story-beat-eyebrow" style="color:${beat.accent};">${eyebrow}</div>
      ${linesHtml}
      ${rewardHtml ? `<div class="story-beat-reward">${rewardHtml}</div>` : ''}
      <div class="story-beat-actions">
        <button class="btn-chunky" id="btnStoryContinue" style="background:linear-gradient(180deg,#FFD43B,#E8590C);color:#140B0C;padding:9px 28px;font-size:14.5px;">${pick(ctaZh, ctaEn)} [SPACE]</button>
        ${!forceShow ? `<button class="btn-chunky" id="btnStorySkipAll" style="background:#2A1B1B;border-color:#5C4038;color:#B99E93;padding:8px 14px;font-size:12px;">${pick('跳過全部劇情', 'Skip All Story')}</button>` : ''}
      </div>
    </div>
  `;
  modal.classList.add('show', 'story-mode');
  renderTutGuideBar();
  const finish = () => {
    window.removeEventListener('keydown', keyHandler, true);
    modal.classList.remove('show', 'story-mode');
    modal.style.removeProperty('--beat-accent');
    renderTutGuideBar();
    if (onDone) onDone();
  };
  const keyHandler = (e) => {
    if (['Space', 'Enter', 'Escape'].includes(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      finish();
    }
  };
  window.addEventListener('keydown', keyHandler, true);
  document.getElementById('btnStoryContinue').onclick = finish;
  const skipBtn = document.getElementById('btnStorySkipAll');
  if (skipBtn) {
    skipBtn.onclick = () => {
      const cur = loadSeenStories();
      cur.skipAll = true;
      saveSeenStories(cur);
      finish();
    };
  }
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
    triggerUnlockHintOnce(
      'corr',
      pick('星象與侵蝕解鎖', 'Zodiac & Corruption'),
      pick('Wave 2 起戰鬥啟用【黃道十二宮】每 5 秒輪轉！上方可調節侵蝕（低＝清明護盾／高＝狂化增傷）。', 'Zodiac Wheel activates at Wave 2 (5s cycle)! Tune Corruption above (Low = Clarity / High = Madness).')
    );
  } else if (state.waveIndex >= 2) {
    triggerUnlockHintOnce(
      'banish',
      pick('控池工具解鎖', 'Banish & Freeze'),
      pick('商店右上「封」可封印單位；「凍結 [F]」可鎖住本輪商店留到下回合。', 'Use "Ban" on shop cards to thin the pool, or "Freeze [F]" to hold this shop next wave.')
    );
  }
}

// Task 010: Static DOM i18n applier + Stronger-Bench Swap detector + Actionable Defeat Coaching
function applyStaticI18n() {
  const versionLabel = isPlaytestMode()
    ? `${GAME_VERSION_TAG} · ${t('playtestTag', {}, '外部試玩版')}`
    : GAME_VERSION_TAG;
  document.title = pick(
    `神蝕：逆弒拉萊耶 | PANTHEON ECLIPSE (${versionLabel})`,
    `PANTHEON ECLIPSE: R'lyeh Reckoning (${versionLabel})`
  );
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const setHtml = (id, val) => { const el = document.getElementById(id); if (el) el.innerHTML = val; };
  setTxt('titleVersionTag', versionLabel);
  setTxt('titleMainHeading', t('titleMain', {}, '神蝕：逆弒拉萊耶'));
  setHtml('titleSubCopy', t('titleSub', {}, '身為被普羅米修斯殘火喚醒的克蘇魯叛逃容器，踏過奧林匹斯、阿斯加德與杜阿特——<br/>在可旋轉的 5×5 星界祭壇上嫁接諸神與神器，親手逆弒你的造物主！'));
  setTxt('btnTitleStart', t('btnTitleStart', {}, '✦ 開啟新遠征（選擇星使化身）'));
  setTxt('btnTitleCodex', t('btnTitleCodex', {}, '❖ 萬神圖鑑（神明 · 遺物 · 宿命 · 黃道）'));
  setTxt('btnTitleSettings', t('btnTitleSettings', {}, '⚙ 音效、BGM 與遊戲設定'));
  setTxt('btnTitleFeedback', t('btnTitleFeedback', {}, '✎ 提供意見（試玩問卷）'));
  setTxt('btnTitleSkipTut', t('btnTitleSkipTut', {}, '⏭ 跳過新手教學（老手直接全系統開放）'));
  setTxt('titleTagRealms', t('titleTagRealms', {}, '古典三神域：希臘 · 北歐 · 埃及'));
  setTxt('titleTagDomains', t('titleTagDomains', {}, '18 大神職權能'));
  setTxt('titleTagFull', t('titleTagFull', {}, '100% 本體無鎖完整架構'));
  setTxt('btnTitleLang', isEn() ? '🌐 EN → 繁體中文' : '🌐 繁中 → English');
  setTxt('btnCorrDown', t('btnPurify', {}, '淨化-'));
  setTxt('btnCorrUp', t('btnSacrifice', {}, '+獻祭'));
  setTxt('synPanelHeader', t('synHeader', {}, '神職共鳴 (18權能) »'));
  setTxt('inspectorPanelHeader', t('inspectorHeader', {}, '神格詳情 »'));
  setTxt('dpsPanelHeader', t('dpsHeader', {}, '即時輸出 »'));
  setTxt('battleLogHeader', t('battleLogHeader', {}, '戰場紀錄'));
  setTxt('btnRefresh', t('refreshBtn', {}, '刷新 2G [D]'));
  setTxt('fightCtaMain', t('fightCta', {}, '開啟激戰！'));
  setTxt('fightCtaSub', t('fightCtaSub', {}, 'BATTLE [ENTER]'));
  setTxt('btnSpeed', t('speedBtn', { spd: state.battleSpeed }, `倍速：${state.battleSpeed}x [X]`));
  setTxt('crashTitle', t('crashTitle', {}, '出了一些問題，請截圖給開發者'));
  setTxt('crashDesc', t('crashDesc', {}, '遊戲偵測到未預期的錯誤。請將下方錯誤訊息截圖回報，我們會立刻修復：'));
  setTxt('btnCrashReload', t('crashReload', {}, '重新整理遊戲'));
  setTxt('btnCrashDismiss', t('crashDismiss', {}, '關閉提示'));
  const setTitle = (id, val) => { const el = document.getElementById(id); if (el) el.title = val; };
  setTitle('btnDuplicator', pick('星界複製器（點擊後選擇祭壇或備戰席單位複製 1★ 分身）', 'Astral Duplicator — click a unit on the Altar or Bench to clone a 1★ copy'));
  setTitle('btnMap', pick('開啟遠征星圖（查看航線與進入各神域支線裂隙）', 'Open Campaign Star Map (view route & enter Side Rifts)'));
  setTitle('btnCodex', pick('萬神圖鑑', 'Pantheon Codex'));
  setTitle('btnTitleMenu', pick('返回主選單', 'Return to Title'));
  setTitle('btnAudio', pick('快速靜音 / 開啟聲音', 'Toggle Mute / Audio'));
  setTitle('btnSettings', pick('音效、BGM 與遊戲設定', 'Audio, BGM & Game Settings'));
  setTitle('btnSandbox', pick('開發者測試工具', 'Developer Sandbox Tools'));
  setTitle('zodiacRibbon', pick('黃道十二宮每 5.0 秒輪轉（受奧術/星象加速影響），Wave 2 起啟用 — 點擊圖鑑查看「黃道十二宮」分頁', 'Zodiac Wheel shifts every 5.0s (accelerated by Arcane/Zodiac Haste) starting Wave 2 — see Codex → Zodiacs for details'));
}

function getUnitPowerScore(slot, def) {
  if (!slot || !def) return 0;
  if (def.isRelicTile) return 45;
  return (def.tier || 1) * 10 + (slot.star || 1) * 7 + (slot.engravings?.length || 0) * 4;
}

function getBenchUpgradeHint() {
  const cfg = getAltarConfig(state.altarLevel);
  if (countPlaced() < cfg.deployCap) return { indices: new Set(), bestBenchName: '', weakestBoardName: '' };
  let minScore = Infinity;
  let weakestBoardName = '';
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const s = state.grid[r][c];
      if (!s) continue;
      const d = DATA.unitsById[s.unitId];
      const sc = getUnitPowerScore(s, d);
      if (sc < minScore) { minScore = sc; weakestBoardName = locUnitName(d); }
    }
  }
  const indices = new Set();
  let bestScore = -1;
  let bestBenchName = '';
  state.bench.forEach((bSlot, i) => {
    if (!bSlot) return;
    const bDef = DATA.unitsById[bSlot.unitId];
    const sc = getUnitPowerScore(bSlot, bDef);
    if (sc >= minScore + 8) {
      indices.add(i);
      if (sc > bestScore) { bestScore = sc; bestBenchName = locUnitName(bDef); }
    }
  });
  return { indices, bestBenchName, weakestBoardName };
}

function buildDefeatCoachingTip(boardState) {
  const benchHint = getBenchUpgradeHint();
  if (benchHint.bestBenchName) {
    return pick(
      `整軍建議：備戰席的【${benchHint.bestBenchName}】明顯強於場上的【${benchHint.weakestBoardName}】，試著把強神拖曳替換上陣！`,
      `Tip: [${benchHint.bestBenchName}] on your Bench is much stronger than [${benchHint.weakestBoardName}] on board—drag to swap them!`
    );
  }
  if (state.engraveBag.length > 0) {
    return pick(
      `整軍建議：上方背包還有 ${state.engraveBag.length} 件待裝刻印還沒裝備！點擊「待裝刻印」再點選主力神明即可大幅增幅！`,
      `Tip: You still have ${state.engraveBag.length} unequipped Engraving(s) in your bag—click the top bar pill to equip them onto a god!`
    );
  }
  const activeCount = (boardState.activeDomains || []).filter(d => d.tier > 0).length;
  const nearDom = (boardState.activeDomains || []).find(d => {
    const nextBp = d.tiers.find(x => x > d.count) || d.tiers[d.tiers.length - 1];
    return d.tier === 0 && nextBp - d.count === 1;
  });
  if (activeCount === 0 && nearDom) {
    const dName = locDomainName(nearDom);
    return pick(
      `整軍建議：目前尚未啟動任何神職共鳴！【${dName}】只差 1 隻就能啟動，留意商店的「共鳴推薦」標籤！`,
      `Tip: No Domain Synergy is active yet—[${dName}] is only 1 unit away! Watch for "Synergy!" tags in the shop.`
    );
  }
  return pick(
    '整軍建議：調整前排坦度站位、按 [R] 旋轉導流箭頭指向主力，或升級祭壇解鎖更高階神明！',
    'Tip: Put tankier units in front, press [R] to aim conduit arrows into your carries, or upgrade the Altar for higher-tier gods!'
  );
}

const stageEl = document.getElementById('gameStage');
const tooltipEl = document.getElementById('tooltip');
const toastEl = document.getElementById('toastBanner');
const renderer = new BattleCanvasRenderer(document.getElementById('battleCanvas'));

let toastTimer = null;
function hideToast() {
  clearTimeout(toastTimer);
  toastEl.classList.remove('show');
}
function isEclipseUnlocked() {
  const meta = loadMetaStats();
  return (meta.wins || 0) > 0 || (meta.cthulhuSlain || 0) > 0 || (meta.cthulhuKills || 0) > 0;
}

const WAVE_TACTIC_FALLBACK_ZH = [
  '雙近戰壓前排 · 後排祭司輸出 — 導流指向主坦/輸出',
  '高攻霜巨破陣 · 冰霧增援 — 推薦壁壘格坦克或 ★★ 單位',
  '首領吞心魔獸半血回血狂暴 — 備妥劇毒減療或高爆發',
  '雙觸手掩護 · Boss 蓄力 2.2s 夢境坍縮 — 留 [SPACE] 打斷',
];
const WAVE_TACTIC_FALLBACK_EN = [
  'Twin melee front + backline cultist — aim arrows at tank/carry',
  'Hard-hitting Frost Giants + reinforcements — Bastion tank or ★★ helps',
  'Boss heals & enrages below 50% HP — bring Poison anti-heal or burst',
  'Twin tentacles + 2.2s Dream Collapse cast — hold [SPACE] to interrupt',
];
function getWaveTacticLine(rawWave, waveIdx = 0) {
  const z = rawWave?.tacticZh || WAVE_TACTIC_FALLBACK_ZH[waveIdx] || WAVE_TACTIC_FALLBACK_ZH[0];
  const e = rawWave?.tacticEn || WAVE_TACTIC_FALLBACK_EN[waveIdx] || WAVE_TACTIC_FALLBACK_EN[0];
  return pick(z, e);
}
function getEnemyRoleMeta(en) {
  if (en?.isBossUnit || en?.role === 'boss' || en?.role === 'Boss') {
    return { cls: 'role-boss', label: 'Boss' };
  }
  const roleStr = String(en?.role || '').toLowerCase();
  if (roleStr === 'ranged' || (!roleStr && (en?.sprite === 'cultist' || (en?.pos && en.pos[1] >= 1)))) {
    return { cls: 'role-ranged', label: 'Ranged' };
  }
  return { cls: 'role-melee', label: 'Melee' };
}

function showToast(msg, ok = false, durationMs = 2400) {
  toastEl.textContent = msg;
  toastEl.className = `toast-banner show ${ok ? 'ok' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), durationMs);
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
  const tw = tooltipEl.offsetWidth || 300;
  const th = tooltipEl.offsetHeight || 170;
  if (x + tw > 1584) x = Math.max(12, x - tw - 28);
  if (y + th > 886) y = Math.max(12, y - th - 28);
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}
function hideTooltip() { tooltipEl.style.display = 'none'; }

function renderDirCompassHtml(dirs = [], isRelic = false, large = false) {
  const has = (d) => dirs.includes(d);
  const cls = (d) => `dc-cell ${has(d) ? `on ${isRelic ? 'relic' : ''}` : ''}`;
  return `
    <div class="dir-compass ${large ? 'lg' : ''}" title="${pick('空間導流方向：', 'Conduit Direction: ')}${dirs.map(getDirLabel).join(' ')}">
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
    loadI18n(),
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
  sfx.setBgmMode?.('prep');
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

function initNewRun(avatarId = state.avatarId, opts = { eclipseLevel: 0 }) {
  stopBattle();
  const av = AVATARS.find(a => a.id === avatarId) || AVATARS[0];
  const ecl = Math.max(0, Math.min(1, Number(opts?.eclipseLevel ?? 0) || 0));
  state.avatarId = av.id;
  state.eclipseLevel = ecl;
  state.waveIndex = 0;
  state.hp = 50;
  state.maxHp = 50;
  state.gold = 16 + (ecl >= 1 ? 4 : 0);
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

  // Signature starting god at [2,1] + 2 companions (matches avatar portrait on frame 1!)
  state.grid[2][1] = { unitId: av.starter[0], star: 1, rot: 0, engravings: [] };
  state.grid[1][2] = { unitId: av.starter[1], star: 1, rot: 0, engravings: [] };
  state.grid[2][2] = { unitId: av.starter[2], star: 1, rot: 0, engravings: [] };
  recordDiscoveredUnits(av.starter);
  const sigCell = [[2, 1], [1, 2], [2, 2]].find(([r, c]) => state.grid[r][c]?.unitId === av.portrait);
  state.selectedCell = sigCell || [2, 1];
  state.tutStep = isTutRunActive() ? 'buy' : 'done';
  state.tutAutoDeployedCell = null;
  state.tutUnlockHint = null;
  state.tutAnnounced = new Set();
  state.cellDeltas = {};
  state.runStartTime = Date.now();
  state.usedSpaceThisRun = false;
  state.tutorialSkippedThisRun = false;
  state.dupHintShownIds = new Set();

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
    const riftOpen = !isTutRunActive(); // Run 1 unlocks Banish & Side Rifts at Wave 3!
    return riftOpen
      ? pick(
          'Act II 阿斯加德解封！北歐神明加入商店（格 1 必出高星援軍）、封印 +2，紫色【縛狼鎖裂隙】已開啟！',
          'Act II Asgard Unlocked! Norse gods enter the shop (Slot 1 guarantees a realm ally), Banish +2, and Gleipnir Rift is open!'
        )
      : pick(
          'Act II 阿斯加德解封！北歐神明加入商店（格 1 必出高星援軍），並已解鎖【深淵侵蝕調律】與神殿利息！',
          'Act II Asgard Unlocked! Norse gods enter the shop (Slot 1 guarantees a realm ally) — Corruption Tuning & Interest are now unlocked!'
        );
  }
  if (announce && waveIdx === 2 && !prevEgypt) {
    state.banishLeft += 2;
    return pick(
      'Act III 杜阿特解封！埃及九柱神與王名圈刻印加入商店、封印 +2，金色【杜阿特審判】支線已開啟！',
      'Act III Duat Unlocked! Egyptian gods & Cartouche Engravings join the shop, Banish +2, and the Hall of Ma\'at Rift is open!'
    );
  }
  if (announce && waveIdx === 3) {
    return pick(
      '宿命終戰開啟！沉沒拉萊耶浮出海面——克蘇魯正在甦醒，切記留好 [SPACE] 打斷牠的【夢境坍縮】！',
      'Final Boss Awakens! Sunken R\'lyeh rises—save [SPACE] to interrupt Cthulhu\'s [Dream Collapse]!'
    );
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
        <div style="font-size:12px;font-weight:900;color:${color};letter-spacing:2px;">${pick('神域推進 · REALM UNLOCKED', 'REALM UNLOCKED')}</div>
        <h2 style="color:#FFD43B;margin:6px 0;font-size:26px;">${title}</h2>
        <p style="color:#FFF5EA;font-size:13.5px;line-height:1.6;">${desc}</p>
        <button class="btn-chunky" id="btnActOk" style="background:${color};color:#140B0C;padding:9px 26px;font-size:15px;">${pick('踏入新神域', 'Enter Realm')}</button>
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
    if (isTutCtrlLocked()) return;
    if (state.gold < 2) { sfx.playReject(); showToast(pick('神幣不足！刷新需要 2G', 'Not enough Gold! Rolling costs 2G.')); return; }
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
  if (isTutCtrlLocked()) return;
  if (state.altarLevel >= 5) return;
  const cost = getUpgradeCost();
  if (state.gold < cost) {
    sfx.playReject();
    showToast(pick(`神幣不足！升級祭壇需要 ${cost}G（每勝一場減價 2G）`, `Not enough Gold! Altar upgrade needs ${cost}G (-2G per main win).`));
    return;
  }
  state.gold -= cost;
  state.altarLevel++;
  state.upgradeDiscount = 0;
  sfx.playMerge();
  const cfg = getAltarConfig(state.altarLevel);
  showToast(pick(`★ 星界祭壇覺醒 Lv.${state.altarLevel}！部署上限 ${cfg.deployCap} · 解鎖 ${cfg.tileCount} 格！`, `★ Astral Altar Lv.${state.altarLevel}! Deploy Cap ${cfg.deployCap} · ${cfg.tileCount} Tiles Unlocked!`), true);
  if (!state.shopFrozen) rollShop(true);
  else renderAll();
}

function adjustCorruption(delta) {
  if (!tutAllows('corr')) { sfx.playReject(); showToast(pick('深淵之血沉睡中（Wave 2 解鎖侵蝕調律）', 'Abyssal Blood dormant (unlocks at Wave 2).')); return; }
  if (state.gold < 3) { sfx.playReject(); showToast(pick('神幣不足！調整侵蝕需要 3G', 'Not enough Gold! Tuning Corruption costs 3G.')); return; }
  const next = Math.max(0, Math.min(100, state.corruption + delta));
  if (next === state.corruption) { sfx.playReject(); showToast(pick('侵蝕度已達極限', 'Corruption is already at its limit.')); return; }
  state.gold -= 3;
  state.corruption = next;
  sfx.playDrop();
  showToast(delta > 0
    ? pick(`獻祭深淵！侵蝕升至 ${state.corruption}%`, `Abyssal Sacrifice! Corruption rose to ${state.corruption}%.`)
    : pick(`聖泉淨化！侵蝕降至 ${state.corruption}%`, `Purified! Corruption dropped to ${state.corruption}%.`), true);
  renderAll();
}

function banishShopSlot(idx, evt) {
  evt.stopPropagation();
  if (!tutAllows('banish')) return;
  if (state.banishLeft <= 0) { sfx.playReject(); showToast(pick('本局封印驅逐次數已用完', 'No Banishes left this run.')); return; }
  const item = state.shop[idx];
  if (!item || item.sold || item.banished) return;
  const def = DATA.unitsById[item.unitId];
  state.banishedIds.add(def.id);
  state.banishLeft--;
  item.banished = true; // Does NOT grant a free reroll (prevents Banish-as-free-roll exploit!)
  sfx.playDrop();
  showToast(pick(`已封印驅逐【${def.name}】！本局不再出現於商店`, `Banished [${locUnitName(def)}]! Removed from this run's shop pool.`), true);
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

function hasNeighborAimingAtEmpty(freedCoords) {
  if (!freedCoords || freedCoords.size === 0) return false;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = state.grid[r]?.[c];
      if (!slot) continue;
      const def = DATA.unitsById[slot.unitId];
      for (const dir of getRotatedDirs(def?.conduitDirs || [], slot.rot || 0)) {
        const [dr, dc] = DIR_OFFSETS[dir];
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        if (freedCoords.has(`${nr},${nc}`) && state.grid[nr][nc] === null) {
          return true;
        }
      }
    }
  }
  return false;
}

function tryAutoMerge(unitId, _ctx = null) {
  const ctx = _ctx || { freedCoords: new Set(), lastToast: '' };
  let merged = false;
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
        if (m.type === 'grid') {
          ctx.freedCoords.add(`${m.r},${m.c}`);
          state.grid[m.r][m.c] = null;
        } else {
          state.bench[m.i] = null;
        }
      }
      sfx.playMerge();
      ctx.lastToast = pick(`★ 三合一自動升星！${DATA.unitsById[unitId].name} 晉升 ${'★'.repeat(star + 1)}`, `★ Auto-Merged! ${locUnitName(DATA.unitsById[unitId])} promoted to ${'★'.repeat(star + 1)}!`);
      merged = true;
      tryAutoMerge(unitId, ctx);
      break;
    }
  }
  if (merged && !_ctx) {
    if (hasNeighborAimingAtEmpty(ctx.freedCoords)) {
      showToast(pick(
        '★ 升星成功！空出鄰格，請按 [R] 重新對準導流！',
        '★ Merged! Neighbor arrow hits an empty tile — press [R] to re-aim!'
      ), true, 3400);
    } else if (ctx.lastToast) {
      showToast(ctx.lastToast, true);
    }
  }
  return merged;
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
  showToast(pick(`★ 滿席直合升星！${DATA.unitsById[unitId].name} 晉升 ${'★'.repeat(incomingStar + 1)}`, `★ Direct Merge! ${locUnitName(DATA.unitsById[unitId])} promoted to ${'★'.repeat(incomingStar + 1)}!`), true);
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
    if (targetSlot.star >= 3) { sfx.playReject(); showToast(pick('該單位已達最高 ★★★ 滿星！', 'Unit is already max ★★★!')); return false; }

    // Strict Anti-Exploit Duplicator: ALWAYS spawns a 1★ copy!
    const owned = getOwnedCounts()[def.id] || { 1: 0, 2: 0 };
    const canInstantMerge = owned[1] >= 2;
    const deployCap = getAltarConfig(state.altarLevel).deployCap;
    const emptyCell = countPlaced() < deployCap ? findEmptyUnlockedCell() : null;
    const freeBenchIdx = state.bench.findIndex(b => !b);

    if (!emptyCell && freeBenchIdx === -1 && !canInstantMerge) {
      sfx.playReject();
      showToast(pick('祭壇與備戰席皆滿！請先清出 1 格備戰席再複製。', 'Altar & Bench are full! Free 1 slot before cloning.'));
      return false;
    }

    state.duplicators--;
    state.targeting = null;
    const autoRot = (emptyCell && state.waveIndex === 0) ? pickBestAutoRotation(emptyCell[0], emptyCell[1], def) : 0;
    const copyObj = { unitId: def.id, star: 1, rot: autoRot, engravings: [] };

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
    showToast(pick(`★ 星界複製器生效！已產出 1★【${def.name}】`, `★ Astral Duplicator! Cloned 1★ [${locUnitName(def)}]`), true);
    renderAll();
    return true;
  }

  if (state.targeting.type === 'engrave') {
    if (def.isRelicTile) {
      sfx.playReject();
      showToast(pick('神器祭壇格（0攻）無法裝備刻印！請點選戰鬥神明。', 'Relic Tiles (0 ATK) cannot hold Engravings—click a combat god!'));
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
    showToast(pick(`✦ 已為【${def.name}】裝備【${spoil.name}】！`, `✦ Equipped [${locSpoil(spoil).name}] onto [${locUnitName(def)}]!`), true);
    renderAll();
    return true;
  }
  return false;
}

// v0.6 UX Helpers: Short Conduit Stat Tag, Smart Auto-Facing, & Tutorial Step-3 Unit Picker
const VISIBLE_STAT_CONDUIT_KEYS = ['corruptionScale', 'flatHp', 'shield', 'atkSpeedPct', 'atkPct'];

function formatShortConduitTag(def, mult = 1) {
  const b = def?.conduitBonus || {};
  const m = Math.max(1, Number(mult) || 1);
  const parts = [];
  if (b.atkPct) parts.push(pick(`攻+${Math.round(b.atkPct * m * 100)}%`, `ATK+${Math.round(b.atkPct * m * 100)}%`));
  if (b.corruptionScale) parts.push(pick(`侵蝕攻+${Math.round(b.corruptionScale * m * 100)}%`, `ATK+${Math.round(b.corruptionScale * m * 100)}%`));
  if (b.flatHp) parts.push(pick(`血+${Math.round(b.flatHp * m)}`, `HP+${Math.round(b.flatHp * m)}`));
  if (b.shield) parts.push(pick(`盾+${Math.round(b.shield * m)}`, `SHD+${Math.round(b.shield * m)}`));
  if (b.atkSpeedPct) parts.push(pick(`速+${Math.round(b.atkSpeedPct * m * 100)}%`, `SPD+${Math.round(b.atkSpeedPct * m * 100)}%`));
  if (b.critChance) parts.push(pick(`暴+${Math.round(b.critChance * m * 100)}%`, `CRIT+${Math.round(b.critChance * m * 100)}%`));
  if (b.lifesteal) parts.push(pick(`吸血+${Math.round(b.lifesteal * m * 100)}%`, `LEECH+${Math.round(b.lifesteal * m * 100)}%`));
  if (b.bonusPoison) parts.push(pick(`劇毒+${Math.round(b.bonusPoison * m)}`, `PSN+${Math.round(b.bonusPoison * m)}`));
  if (b.bonusBurn) parts.push(pick(`灼燒+${Math.round(b.bonusBurn * m)}`, `BURN+${Math.round(b.bonusBurn * m)}`));
  if (b.bonusChain) parts.push(pick(`雷鏈+${Math.round(b.bonusChain * m)}`, `CHAIN+${Math.round(b.bonusChain * m)}`));
  if (b.frostSlow) parts.push(pick('冰緩', 'FROST'));
  if (b.zodiacHaste) parts.push(pick('星象加速', 'ZODIAC+'));
  if (b.onCritTeamShield) parts.push(pick('暴擊全盾', 'CRIT SHD'));
  if (b.onCritBurn) parts.push(pick('暴擊灼燒', 'CRIT BURN'));
  if (b.onKillAtk) parts.push(pick(`斬殺攻+${Math.round(b.onKillAtk * m)}`, `KILL+${Math.round(b.onKillAtk * m)}`));
  if (b.executeBonusPct) parts.push(pick(`斬殺+${Math.round(b.executeBonusPct * m * 100)}%`, `EXEC+${Math.round(b.executeBonusPct * m * 100)}%`));
  if (b.onKillResetCd) parts.push(pick('擊殺回能', 'KILL CD'));
  const base = parts.slice(0, 2).join(' ') || pick('導流', 'BUFF');
  return m > 1.01 ? `${base} (×${m.toFixed(1)})` : base;
}

// v0.8.0 Hub Resonance helpers (uses combat engine fields when present, safely falls back to boardState.links)
function getUnitIncomingCount(compUnit, r, c, links) {
  if (typeof compUnit?.incomingLinkCount === 'number' && Number.isFinite(compUnit.incomingLinkCount)) {
    return compUnit.incomingLinkCount;
  }
  let cnt = 0;
  for (const lk of (links || [])) {
    if (lk.to && lk.to[0] === r && lk.to[1] === c) cnt++;
  }
  return cnt;
}
function getUnitResonanceMult(compUnit, incomingCnt) {
  if (typeof compUnit?.resonanceMult === 'number' && Number.isFinite(compUnit.resonanceMult)) {
    return compUnit.resonanceMult;
  }
  return incomingCnt >= 3 ? 1.30 : incomingCnt === 2 ? 1.15 : 1.0;
}
function countOutgoingAllyLinks(r, c, def, rot) {
  let cnt = 0;
  for (const dir of getRotatedDirs(def?.conduitDirs || [], rot || 0)) {
    const [dr, dc] = DIR_OFFSETS[dir];
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.grid[nr][nc]) cnt++;
  }
  return cnt;
}
function renderZodiacIconSvg(id, color = '#FFD43B', size = 30) {
  const s = `width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"`;
  if (id === 'aries') return `<svg ${s}><path d="M16 26V13"/><path d="M16 13c0-5-5-8-8-5s-1 7 2 7"/><path d="M16 13c0-5 5-8 8-5s1 7-2 7"/></svg>`;
  if (id === 'taurus') return `<svg ${s}><circle cx="16" cy="19" r="7.5"/><path d="M8 7c0 4 3 6.5 8 6.5S24 11 24 7"/></svg>`;
  if (id === 'leo') return `<svg ${s}><circle cx="11.5" cy="18" r="4.5"/><path d="M14.5 14.5C15 8 22 6 23 13s-3 12 2 13"/></svg>`;
  if (id === 'scorpio') return `<svg ${s}><path d="M6 10v13"/><path d="M6 13c0-4 6-4 6 0v10"/><path d="M12 13c0-4 6-4 6 0v8c0 3 2 5 5 5h3"/><path d="M23 23l3 3-3 3"/></svg>`;
  if (id === 'libra') return `<svg ${s}><path d="M6 23h20"/><path d="M6 18h6a4 4 0 1 1 8 0h6"/></svg>`;
  return `<svg ${s}><path d="M5 13l4-3 4 3 4-3 4 3 4-3 2 2"/><path d="M5 21l4-3 4 3 4-3 4 3 4-3 2 2"/></svg>`;
}

function pickBestAutoRotation(r, c, def) {
  const dirs = def?.conduitDirs || [];
  if (dirs.length === 0 || dirs.length >= 4) return 0;
  let bestRot = 0;
  let bestScore = -9999;
  for (let rot = 0; rot < 4; rot++) {
    let score = 0;
    for (const dir of getRotatedDirs(dirs, rot)) {
      const [dr, dc] = DIR_OFFSETS[dir];
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) {
        score -= 8;
      } else if (isCellLocked(nr, nc, state.altarLevel)) {
        score -= 6;
      } else if (state.grid[nr][nc]) {
        score += 12;
      } else {
        score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRot = rot;
    }
  }
  return bestRot;
}

function pickBestTutRotateCell() {
  let bestCell = null;
  let bestScore = -9999;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = state.grid[r][c];
      if (!slot) continue;
      const def = DATA.unitsById[slot.unitId];
      const dirs = def?.conduitDirs || [];
      if (dirs.length === 0 || dirs.length >= 4) continue;
      const bKeys = Object.keys(def.conduitBonus || {});
      const hasVisibleStat = bKeys.some(k => VISIBLE_STAT_CONDUIT_KEYS.includes(k));
      let adjAllies = 0;
      let rotCanHitAlly = false;
      let curHitsAlly = false;
      for (const [dr, dc] of Object.values(DIR_OFFSETS)) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.grid[nr][nc]) adjAllies++;
      }
      const curDirs = getRotatedDirs(dirs, slot.rot || 0);
      for (const dir of curDirs) {
        const [dr, dc] = DIR_OFFSETS[dir];
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.grid[nr][nc]) curHitsAlly = true;
      }
      for (let rot = 0; rot < 4; rot++) {
        if (rot === (slot.rot || 0)) continue;
        for (const dir of getRotatedDirs(dirs, rot)) {
          const [dr, dc] = DIR_OFFSETS[dir];
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.grid[nr][nc]) rotCanHitAlly = true;
        }
      }
      let score = 0;
      if (hasVisibleStat) score += 40;
      if (rotCanHitAlly) score += 25;
      if (!curHitsAlly && rotCanHitAlly) score += 15; // Pressing [R] will create a brand-new stat jump!
      score += adjAllies * 4;
      if (score > bestScore) {
        bestScore = score;
        bestCell = [r, c];
      }
    }
  }
  return bestCell;
}

function buyShopSlot(idx) {
  const item = state.shop[idx];
  if (!item || item.sold || item.banished) return;
  const def = DATA.unitsById[item.unitId];
  const price = getShopPrice(item, def);
  if (state.gold < price) {
    sfx.playReject();
    showToast(pick(`神幣不足！需要 ${price}G（目前 ${state.gold}G）`, `Not enough Gold! Needs ${price}G (have ${state.gold}G)`));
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
    showToast(pick(`祭壇 (${deployCap}/${deployCap}) 與備戰席 (${BENCH_SIZE}/${BENCH_SIZE}) 皆已滿！請升級祭壇或出售單位。`, `Altar (${deployCap}/${deployCap}) & Bench (${BENCH_SIZE}/${BENCH_SIZE}) full! Upgrade Altar or sell a unit.`));
    return;
  }

  state.gold -= price;
  item.sold = true;
  sfx.playCoin();
  recordDiscoveredUnits([def.id]);

  const isRun1FirstBuy = isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy';
  // v0.8.0: Keep smart auto-facing strictly on Wave 1 for effortless onboarding; Wave 2+ defaults to rot 0 so players actively earn Conduit Hubs via [R]!
  let autoRot = (emptyCell && state.waveIndex === 0) ? pickBestAutoRotation(emptyCell[0], emptyCell[1], def) : 0;
  if (isRun1FirstBuy && emptyCell) {
    autoRot = (autoRot + 3) % 4; // Exactly 1 clockwise [R] press away from optimal!
  }
  const newObj = { unitId: def.id, star: item.star || 1, rot: autoRot, engravings: [] };
  let placedOnAltar = null;
  let didMerge = false;
  if (canDirectMerge && !emptyCell && freeBenchIdx === -1) {
    // Strictly atomic merge — never overflows deployCap!
    didMerge = atomicDirectMerge(def.id, newObj.star, newObj);
    placedOnAltar = state.selectedCell;
  } else if (emptyCell) {
    state.grid[emptyCell[0]][emptyCell[1]] = newObj;
    state.selectedCell = emptyCell; state.selectedBench = null;
    placedOnAltar = emptyCell;
    if (!tryAutoMerge(def.id)) {
      // Suppress redundant toast during Run 1 Step 1 (Step 2 tutorial bar announces auto-deploy!)
      if (!isRun1FirstBuy) {
        const linkedCnt = countOutgoingAllyLinks(emptyCell[0], emptyCell[1], def, newObj.rot);
        if (state.waveIndex >= 1 && linkedCnt === 0) {
          showToast(pick(`✦ ${locUnitName(def)} 已部署 — 目前 0 連線，按 [R] 旋轉對準隊友！`, `✦ ${locUnitName(def)} deployed — 0 links yet, press [R] to aim!`), true);
        } else {
          showToast(pick(`✦ ${locUnitName(def)} 已自動部署於祭壇！`, `✦ ${locUnitName(def)} auto-deployed onto the Altar!`), true);
        }
      }
    } else {
      didMerge = true;
      placedOnAltar = state.selectedCell;
    }
  } else if (freeBenchIdx !== -1) {
    state.bench[freeBenchIdx] = newObj;
    state.selectedBench = freeBenchIdx; state.selectedCell = null;
    if (!tryAutoMerge(def.id)) {
      showToast(pick(`祭壇已達上限 (${deployCap}/${deployCap})，${locUnitName(def)} 已放入備戰席！`, `Altar full (${deployCap}/${deployCap})—${locUnitName(def)} moved to Bench!`), true);
    } else {
      didMerge = true;
      placedOnAltar = state.selectedCell;
    }
  } else {
    didMerge = atomicDirectMerge(def.id, newObj.star, newObj);
    placedOnAltar = state.selectedCell;
  }

  // v0.8.2: Duplicate-Card 2/3 Merge & Unique-Domain Micro-Hint (once per unit per run, never during Run 1 Step 1!)
  if (!didMerge && !isRun1FirstBuy) {
    if (!state.dupHintShownIds) state.dupHintShownIds = new Set();
    const ownedAfter = getOwnedCounts()[def.id] || { 1: 0, 2: 0, 3: 0 };
    const totalOwned = (ownedAfter[1] || 0) + (ownedAfter[2] || 0) + (ownedAfter[3] || 0);
    if ((ownedAfter[1] === 2 || totalOwned === 2) && !state.dupHintShownIds.has(def.id)) {
      state.dupHintShownIds.add(def.id);
      showToast(pick(
        `已持有 2/3【${locUnitName(def)}】：再買 1 張自動升 ★★！（同名不重複計共鳴）`,
        `2/3 [${locUnitName(def)}] owned — buy 1 more to merge ★★! (Dupes don't stack synergies)`
      ), true, 3400);
    }
  }

  if (isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy') {
    state.tutAutoDeployedCell = placedOnAltar ? [...placedOnAltar] : null;
    state.tutStep = 'place';
  }

  hideTooltip();
  renderAll();
}

function rotateSelected() {
  if (!state.selectedCell) { sfx.playReject(); showToast(pick('請先點選祭壇上的單位再按 [R] 旋轉導流！', 'Select a unit on the Altar first, then press [R] to rotate!')); return; }
  const [r, c] = state.selectedCell;
  const slot = state.grid[r]?.[c];
  if (!slot) return;

  const beforeBoard = getCurrentBoardState();
  const beforeMap = new Map(beforeBoard.computedUnits.map(u => [`${u.r},${u.c}`, u]));
  const beforeInMap = new Map(beforeBoard.computedUnits.map(u => [`${u.r},${u.c}`, getUnitIncomingCount(u, u.r, u.c, beforeBoard.links)]));
  const beforeResMap = new Map(beforeBoard.computedUnits.map(u => {
    const k = `${u.r},${u.c}`;
    return [k, getUnitResonanceMult(u, beforeInMap.get(k))];
  }));
  const beforeLinksCount = beforeBoard.links.length;

  slot.rot = ((slot.rot || 0) + 1) % 4;
  sfx.playRotate();

  const afterBoard = getCurrentBoardState();
  const linksNow = afterBoard.links.length;
  if (linksNow > 0) sfx.playConnect(linksNow);

  // Instant visual stat-delta & Hub Resonance feedback for buffed allies!
  const newDeltas = {};
  const deltaSummary = [];
  let formedNewHub = false;
  let formedNewLink = linksNow > beforeLinksCount;
  for (const au of afterBoard.computedUnits) {
    const key = `${au.r},${au.c}`;
    const bu = beforeMap.get(key);
    if (!bu) continue;
    const dAtk = au.atk - bu.atk;
    const dHp = au.maxHp - bu.maxHp;
    const dShd = au.shield - bu.shield;
    const dSpd = +(au.atkSpeed - bu.atkSpeed).toFixed(2);
    const dBuffs = (au.breakdown?.conduitSources?.length || 0) - (bu.breakdown?.conduitSources?.length || 0);
    const afterIn = getUnitIncomingCount(au, au.r, au.c, afterBoard.links);
    const beforeIn = beforeInMap.get(key) || 0;
    const afterRes = getUnitResonanceMult(au, afterIn);
    const beforeRes = beforeResMap.get(key) || 1;
    const gainedHub = afterIn >= 2 && afterRes > beforeRes + 0.01;
    if (gainedHub) formedNewHub = true;
    if (afterIn > beforeIn) formedNewLink = true;
    const parts = [];
    if (gainedHub) parts.push(`×${afterRes.toFixed(2)}`);
    if (dAtk > 0) parts.push(pick(`攻+${dAtk}`, `ATK+${dAtk}`));
    if (dHp > 0) parts.push(pick(`血+${dHp}`, `HP+${dHp}`));
    if (dShd > 0) parts.push(pick(`盾+${dShd}`, `SHD+${dShd}`));
    if (dSpd > 0.01) parts.push(pick(`速+${dSpd}`, `SPD+${dSpd}`));
    if (parts.length > 0) {
      newDeltas[key] = { text: parts.join(' '), isHub: gainedHub };
      deltaSummary.push(`${locUnitName(au.def)} ${parts.join(', ')}`);
    } else if (dBuffs > 0 || (afterIn > beforeIn && dBuffs >= 0)) {
      const shortTag = formatShortConduitTag(DATA.unitsById[slot.unitId]);
      newDeltas[key] = { text: shortTag, isHub: gainedHub };
      deltaSummary.push(`${locUnitName(au.def)} ${shortTag}`);
    }
  }
  state.cellDeltas = newDeltas;
  clearTimeout(cellDeltaTimer);
  if (Object.keys(newDeltas).length > 0) {
    cellDeltaTimer = setTimeout(() => { state.cellDeltas = {}; renderAll(); }, 2200);
  }

  // v0.8.0 Fix: Never skip Wave 1 Step 3 (rotate) when rotating during Step 2 (place)!
  if (isTutRunActive() && state.waveIndex === 0) {
    if (state.tutStep === 'place') state.tutStep = 'rotate';
    else if (state.tutStep === 'rotate') state.tutStep = 'fight';
  }
  renderAll();

  // v0.8.1 Tactile rotation micro-spring & expanding SVG shock-ring!
  const rotCellEl = document.getElementById('altarGrid')?.children[r * GRID_SIZE + c];
  if (rotCellEl) {
    rotCellEl.style.setProperty('--rot-dir', (slot.rot % 2 === 0) ? '-1' : '1');
    rotCellEl.classList.remove('just-rotated');
    void rotCellEl.offsetWidth;
    rotCellEl.classList.add('just-rotated');
    rotCellEl.addEventListener('animationend', () => rotCellEl.classList.remove('just-rotated'), { once: true });
  }
  const slotDef = DATA.unitsById[slot.unitId];
  const rippleColor = formedNewHub ? '#FFD43B' : formedNewLink ? (slotDef?.isRelicTile ? '#38D9A9' : '#FFD43B') : '#DFC9B8';
  spawnConduitRipple(r, c, rippleColor, formedNewHub);
}

function spawnConduitRipple(r, c, color = '#FFD43B', isDoubleHub = false) {
  const svg = document.getElementById('conduitSvg');
  if (!svg) return;
  const cx = c * 108 + 48;
  const cy = r * 108 + 48;
  const ns = 'http://www.w3.org/2000/svg';
  const makeRing = (delayMs, strokeColor, strokeW) => {
    const appendAndPlay = () => {
      if (!svg.isConnected) return;
      const ring = document.createElementNS(ns, 'circle');
      ring.setAttribute('cx', String(cx));
      ring.setAttribute('cy', String(cy));
      ring.setAttribute('r', '22');
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke', strokeColor);
      ring.setAttribute('stroke-width', String(strokeW));
      ring.setAttribute('opacity', '0');
      ring.setAttribute('filter', 'url(#conduitGlow)');
      const animR = document.createElementNS(ns, 'animate');
      animR.setAttribute('attributeName', 'r');
      animR.setAttribute('from', '22');
      animR.setAttribute('to', '62');
      animR.setAttribute('dur', '280ms');
      animR.setAttribute('begin', 'indefinite');
      animR.setAttribute('fill', 'freeze');
      animR.setAttribute('calcMode', 'spline');
      animR.setAttribute('keySplines', '0.16 1 0.3 1');
      const animO = document.createElementNS(ns, 'animate');
      animO.setAttribute('attributeName', 'opacity');
      animO.setAttribute('values', '0.95;0');
      animO.setAttribute('dur', '280ms');
      animO.setAttribute('begin', 'indefinite');
      animO.setAttribute('fill', 'freeze');
      ring.appendChild(animR);
      ring.appendChild(animO);
      svg.appendChild(ring);
      try { animR.beginElement(); animO.beginElement(); } catch (_) { ring.setAttribute('opacity', '0.9'); }
      setTimeout(() => { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 340);
    };
    if (delayMs > 0) setTimeout(appendAndPlay, delayMs);
    else appendAndPlay();
  };
  makeRing(0, color, isDoubleHub ? 4 : 3);
  if (isDoubleHub) {
    makeRing(110, '#FFE066', 2.8);
  }
}

function sellSelected() {
  const refundEngravings = (slot) => {
    if (slot.engravings?.length > 0) {
      state.engraveBag.push(...slot.engravings);
      return pick(`（已退還 ${slot.engravings.length} 件刻印至背包！）`, ` (Refunded ${slot.engravings.length} Engraving(s) to bag!)`);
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
    showToast(pick(`已出售備戰席 ${def.name} (+${refund}G)${engNote}`, `Sold bench ${locUnitName(def)} (+${refund}G)${engNote}`), true);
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
  showToast(pick(`已出售 ${def.name} (+${refund}G)${engNote}`, `Sold ${locUnitName(def)} (+${refund}G)${engNote}`), true);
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
    const best = pickBestTutRotateCell();
    if (best) { state.selectedCell = best; state.selectedBench = null; }
  }
  renderAll();
}

function moveBenchToGrid(bi, r, c) {
  if (isCellLocked(r, c, state.altarLevel) || !state.bench[bi]) return;
  const target = state.grid[r][c];
  const cap = getAltarConfig(state.altarLevel).deployCap;
  if (!target && countPlaced() >= cap) {
    sfx.playReject();
    showToast(pick(`祭壇部署上限為 ${cap} 隻！請拖曳至場上單位互換，或升級祭壇。`, `Deploy cap is ${cap}! Drag onto an existing unit to swap, or upgrade Altar.`));
    return;
  }
  const prevLinks = getCurrentBoardState().links.length;
  const movedSlot = state.bench[bi];
  const movedDef = DATA.unitsById[movedSlot.unitId];
  state.grid[r][c] = movedSlot;
  state.bench[bi] = target;
  state.selectedCell = [r, c]; state.selectedBench = null;
  state.hoverPreview = null;
  const nextLinks = getCurrentBoardState().links.length;
  if (nextLinks > prevLinks) sfx.playConnect(nextLinks);
  else sfx.playDrop();
  if (target) {
    const targetDef = DATA.unitsById[target.unitId];
    showToast(pick(`⇄ 已互換【${locUnitName(movedDef)}】↔【${locUnitName(targetDef)}】`, `⇄ Swapped [${locUnitName(movedDef)}] ↔ [${locUnitName(targetDef)}]`), true);
  } else {
    showToast(pick(`✦ ${locUnitName(movedDef)} 已上陣至祭壇！`, `✦ ${locUnitName(movedDef)} deployed to Altar!`), true);
  }
  if (isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'place') {
    state.tutStep = 'rotate';
    const best = pickBestTutRotateCell();
    if (best) { state.selectedCell = best; state.selectedBench = null; }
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
      buy: {
        pill: pick('教學 1/4', 'STEP 1/4'),
        text: pick('點選下方高亮的商店卡片，招募一位新神明！', 'Click the highlighted shop card below to recruit a new god!'),
        nextLbl: null,
      },
      place: state.tutAutoDeployedCell
        ? {
            pill: pick('教學 2/4', 'STEP 2/4'),
            text: pick('新神明已自動上陣於高亮格！可拖曳調整站位，或按「下一步」學旋轉。', 'Your new god deployed automatically! Drag to reposition, or click "Next" to learn rotation.'),
            nextLbl: pick('下一步 →', 'Next →'),
          }
        : {
            pill: pick('教學 2/4', 'STEP 2/4'),
            text: pick('點選備戰席高亮單位，再點祭壇空格上陣！', 'Click the highlighted unit on your Bench, then click an open altar tile!'),
            nextLbl: pick('下一步 →', 'Next →'),
          },
      rotate: {
        pill: pick('教學 3/4', 'STEP 3/4'),
        text: pick('按 [R]（或點右側「旋轉」）轉動導流箭頭指向隊友，即時查看數值增幅！', 'Press [R] (or click "Rotate") to aim conduit arrows at allies and watch stats jump!'),
        nextLbl: pick('知道了', 'Got it'),
      },
      fight: {
        pill: pick('教學 4/4', 'STEP 4/4'),
        text: pick('陣型完成！按右下角【開啟激戰】（戰鬥中充能滿可按 [SPACE] 施放干預技）！', 'Formation ready! Click [BATTLE!] (press [SPACE] when charged in combat)!'),
        nextLbl: pick('知道了', 'Got it'),
      },
    };
    const cfg = stepMap[state.tutStep];
    bar.innerHTML = `
      <span class="tut-step-pill">${cfg.pill}</span>
      <span class="tut-guide-text">${cfg.text}</span>
      ${cfg.nextLbl ? `<button class="tut-mini-btn primary" id="btnTutNext">${cfg.nextLbl}</button>` : ''}
      <button class="tut-mini-btn" id="btnTutSkip">${pick('跳過教學', 'Skip')}</button>
    `;
    bar.classList.add('show');
    const nxtBtn = document.getElementById('btnTutNext');
    if (nxtBtn) {
      nxtBtn.onclick = () => {
        if (state.tutStep === 'place') {
          state.tutStep = 'rotate';
          const best = pickBestTutRotateCell();
          if (best) {
            state.selectedCell = best;
            state.selectedBench = null;
          } else if (!state.selectedCell) {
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
      <button class="tut-mini-btn primary" id="btnTutAck">${pick('知道了', 'Got it')}</button>
    `;
    bar.classList.add('show');
    document.getElementById('btnTutAck').onclick = () => {
      state.tutUnlockHint = null;
      renderTutGuideBar();
    };
    return;
  }

  // Priority 3: Wave 2 Goal Continuity Micro-Guide (prevents post-Wave-1 drop-off!)
  if (state.waveIndex === 1 && !state.tutWave2GoalAck) {
    bar.innerHTML = `
      <span class="tut-step-pill" style="background:#74C0FC;">${pick('Wave 2 目標', 'WAVE 2 GOAL')}</span>
      <span class="tut-guide-text">${pick('升級祭壇 [U] 解鎖更多格子、湊 3 隻同名自動升 ★★，或試試上方【侵蝕調律】！', 'Upgrade Altar [U] for more slots, buy 3 copies to auto-merge ★★, or try Corruption Tuning above!')}</span>
      <button class="tut-mini-btn primary" id="btnTutW2Ack">${pick('知道了', 'Got it')}</button>
    `;
    bar.classList.add('show');
    document.getElementById('btnTutW2Ack').onclick = () => {
      state.tutWave2GoalAck = true;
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
  // Task 010A UX Fix #1: Guard against stale engrave/duplicator targeting across waves
  if (state.targeting?.type === 'engrave' && !state.engraveBag[state.targeting.bagIndex]) {
    state.targeting = null;
  }
  if (state.targeting?.type === 'duplicator' && state.duplicators <= 0) {
    state.targeting = null;
  }

  const boardState = getCurrentBoardState();
  const cfg = getAltarConfig(state.altarLevel);
  const curWaveRaw = DATA.waves[state.waveIndex] || DATA.waves[DATA.waves.length - 1];
  const curWave = locWave(curWaveRaw);
  const av = locAvatar(AVATARS.find(a => a.id === state.avatarId) || AVATARS[0]);
  const actKey = curWaveRaw.isBoss ? 'rlyeh' : (curWaveRaw.realm || 'greek');
  stageEl.dataset.act = actKey;
  const showCorr = tutAllows('corr');
  const showInterest = tutAllows('interest');
  const showBanish = tutAllows('banish');
  const showFreeze = tutAllows('freeze');
  const showDup = tutAllows('duplicator');
  const showFate = tutAllows('fate');
  const showRift = tutAllows('side_rift');

  const waveBadgeEl = document.getElementById('waveBadge');
  const eclBadgeHtml = (state.eclipseLevel || 0) >= 1 ? `<span class="eclipse-hud-badge">E+1</span>` : '';
  waveBadgeEl.innerHTML = `${eclBadgeHtml}Wave ${curWave.wave}/4 · ${curWave.title}`;
  document.getElementById('hpBadge').innerHTML = `${UI_ICONS.hp(14)} ${state.hp}/${state.maxHp}`;
  document.getElementById('goldBadge').innerHTML = showInterest
    ? `${UI_ICONS.coin(14)} ${state.gold}G (+${getInterestPreview()})`
    : `${UI_ICONS.coin(14)} ${state.gold}G`;
  document.getElementById('btnMap').innerHTML = `${UI_ICONS.map(13)} ${pick('星圖', 'Map')}`;
  document.getElementById('btnCodex').innerHTML = `${UI_ICONS.codex(13)} ${pick('圖鑑', 'Codex')}`;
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
    document.getElementById('corrText').textContent = pick('深淵之血沉睡中', 'Abyssal Blood Dormant');
    corrFill.style.width = `${state.corruption}%`;
    corrFill.style.background = 'linear-gradient(90deg, #495057, #6C5A55)';
    document.getElementById('corrTuner').className = 'corr-tuner tut-locked';
  } else {
    const corrTag = state.corruption >= 70 ? pick('狂化!', 'Madness!') : state.corruption > 30 ? pick('共鳴', 'Resonance') : pick('清明', 'Clarity');
    document.getElementById('corrText').textContent = pick(`侵蝕 ${state.corruption}% · ${corrTag}`, `Corr ${state.corruption}% · ${corrTag}`);
    corrFill.style.width = `${state.corruption}%`;
    corrFill.style.background = state.corruption >= 70
      ? 'linear-gradient(90deg, #7950F2, #20C997)'
      : state.corruption > 30
      ? 'linear-gradient(90deg, #339AF0, #9775FA)'
      : 'linear-gradient(90deg, #339AF0, #40C057)';
    document.getElementById('corrTuner').className = `corr-tuner ${state.corruption >= 70 ? 'madness' : ''}`;
  }

  // Realm Strip
  const realmsMeta = [['greek', pick('希臘', 'Greek')], ['norse', pick('北歐', 'Norse')], ['egypt', pick('埃及', 'Egypt')]];
  document.getElementById('realmStrip').innerHTML = realmsMeta.map(([k, lbl]) => {
    const on = state.unlockedRealms.has(k);
    return `<span class="realm-pill ${on ? `unlocked-${k}` : ''}" data-realm-tip="${k}" style="display:inline-flex;align-items:center;gap:3px;">${lbl}${on ? ' ✓' : UI_ICONS.lock(11)}</span>`;
  }).join('');
  document.querySelectorAll('[data-realm-tip]').forEach(el => {
    el.addEventListener('mousemove', (e) => {
      const k = el.dataset.realmTip;
      const on = state.unlockedRealms.has(k);
      const tipMap = {
        greek: pick('Act I 起跑神域（奧林匹斯與冥界支線）', 'Act I starting realm (Olympus & Tartarus Rift).'),
        norse: pick('抵達 Wave 2 自動解封北歐神明、2★援軍與縛狼鎖支線', 'Unlocks at Wave 2: Norse gods, 2★ shop offers & Gleipnir Rift.'),
        egypt: pick('抵達 Wave 3 自動解封埃及九柱神、王名圈與杜阿特支線', 'Unlocks at Wave 3: Egyptian gods, Cartouche engravings & Duat Trial.'),
      };
      showTooltip(`<div style="color:#FFD43B;font-weight:900;">${on ? pick('已解封神域', 'Unlocked Realm') : pick('未踏足神域（暫不出現在商店）', 'Locked Realm (Not in shop yet)')}</div><div style="margin-top:4px;">${tipMap[k]}</div>`, e);
    });
    el.addEventListener('mouseleave', hideTooltip);
  });

  // Engraving Bag Pill + Duplicator Pill + Targeting Banner
  const bagBtn = document.getElementById('btnEngraveBag');
  if (tutAllows('engrave_bag') && state.engraveBag.length > 0) {
    bagBtn.style.display = 'inline-block';
    const armedEng = state.targeting?.type === 'engrave';
    bagBtn.textContent = armedEng ? pick('點選戰鬥神明裝備！', 'Click a God to Equip!') : pick(`待裝刻印 ×${state.engraveBag.length}`, `Engravings ×${state.engraveBag.length}`);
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
    dupBtn.innerHTML = armedDup ? pick('點選單位複製 1★！', 'Click Unit to Clone!') : `${UI_ICONS.dup(13)} ${pick('複製', 'Clone')} ×${state.duplicators}`;
    dupBtn.className = `btn-chunky pill-teal ${armedDup ? 'dup-armed' : ''}`;
  }

  const tBanner = document.getElementById('targetingBanner');
  if (state.targeting?.type === 'duplicator') {
    tBanner.innerHTML = `<span>${t('targetDup', {}, '★ 複製模式：點擊祭壇或備戰席上任一單位複製 1★ 分身')}</span><button class="targeting-cancel-btn" id="btnCancelTarget">${t('cancel', {}, '取消 [ESC]')}</button>`;
    tBanner.classList.add('show');
    document.getElementById('btnCancelTarget').onclick = () => { state.targeting = null; renderAll(); };
  } else if (state.targeting?.type === 'engrave') {
    const sp = locSpoil(state.engraveBag[state.targeting.bagIndex]);
    tBanner.innerHTML = `<span>${t('targetEngrave', { name: sp?.name || '' }, `✦ 刻印模式：請點擊任一可戰鬥神明裝備【${sp?.name || ''}】（自動排除 0 攻神器格）`)}</span><button class="targeting-cancel-btn" id="btnCancelTarget">${t('cancel', {}, '取消 [ESC]')}</button>`;
    tBanner.classList.add('show');
    document.getElementById('btnCancelTarget').onclick = () => { state.targeting = null; renderAll(); };
  } else {
    tBanner.classList.remove('show');
  }

  // Side Branch Availability Indicator (Integrated cleanly into Map button!)
  const availBranches = DATA.sideBranches.filter(b => state.unlockedRealms.has(b.realm) && !state.completedBranchesThisRun.has(b.id));
  document.getElementById('btnMap').innerHTML = (showRift && availBranches.length > 0)
    ? `${UI_ICONS.map(13)} ${pick(`星圖 · ${availBranches.length}裂隙`, `Map · ${availBranches.length} ${availBranches.length === 1 ? 'Rift' : 'Rifts'}`)}`
    : `${UI_ICONS.map(13)} ${pick('星圖', 'Map')}`;

  const altarLbl = locAltarLabel(state.altarLevel, cfg.label);
  document.getElementById('altarCounter').textContent = t('altarCounter', { lv: state.altarLevel, label: altarLbl, dep: boardState.placedCount, cap: cfg.deployCap }, `祭壇 Lv.${state.altarLevel} · ${boardState.placedCount}/${cfg.deployCap}`);
  document.getElementById('altarCounter').title = pick(`星界祭壇 Lv.${state.altarLevel}（${altarLbl}）· 部署 ${boardState.placedCount}/${cfg.deployCap}`, `Astral Altar Lv.${state.altarLevel} (${altarLbl}) · Deployed ${boardState.placedCount}/${cfg.deployCap}`);
  document.getElementById('avatarTag').textContent = t('avatarTag', { name: av.name, snap: av.snapName }, av.name);
  const banishEl = document.getElementById('banishBadge');
  banishEl.style.display = showBanish ? 'inline' : 'none';
  banishEl.textContent = t('banishBadge', { n: state.banishLeft }, `封印：${state.banishLeft}次`);
  document.getElementById('streakBadge').textContent = t('streakBadge', { n: state.winStreak }, `連勝 ${state.winStreak}`);
  const nextEnemyEl = document.getElementById('nextEnemyPreview');
  const nextEnemyTxt = t('nextEnemy', { title: curWave.title }, `下戰：${curWave.title}`);
  nextEnemyEl.textContent = `▸ ${curWave.title}`;
  nextEnemyEl.title = `${nextEnemyTxt}${curWave.act ? ` (${curWave.act})` : ''}`;

  // v0.7.1/v0.8.0 Run 1 Wave 1 True Simple Start & Step 1 Focus Spotlight classes
  const isW1Simple = isTutRunActive() && state.waveIndex === 0;
  const tutCtrlLocked = isTutCtrlLocked();
  stageEl.classList.toggle('tut-w1-simple', isW1Simple);
  stageEl.classList.toggle('tut-w1-step-buy', isW1Simple && state.tutStep === 'buy');
  stageEl.classList.toggle('tut-w1-locked-ctrl', tutCtrlLocked);

  // Upgrade Altar Button
  const upBtn = document.getElementById('btnUpgradeAltar');
  const upCost = getUpgradeCost();
  if (state.altarLevel >= 5) {
    upBtn.textContent = t('upgradeMax', {}, '★ 祭壇滿級 Lv.5');
    upBtn.style.opacity = tutCtrlLocked ? '' : '0.72';
  } else {
    upBtn.textContent = t('upgradeBtn', { lv: state.altarLevel, next: state.altarLevel + 1, cost: upCost }, `升級 Lv.${state.altarLevel}→${state.altarLevel + 1} (${upCost}G) [U]`);
    upBtn.style.opacity = tutCtrlLocked ? '' : (state.gold >= upCost ? '1' : '0.65');
  }

  // Left: Synergies (Task 010A UX Fix #3: Sort Active -> 1-Away -> Others + highlight 1-Away!)
  const synList = document.getElementById('synergyList');
  synList.innerHTML = '';
  const deployedUnitIds = new Set(boardState.computedUnits.map(u => u.def.id));
  const nearDomainIds = new Set();
  const sortedDomains = [...boardState.activeDomains].sort((a, b) => {
    const aNear = a.tier === 0 && ((a.tiers.find(x => x > a.count) || a.tiers[0]) - a.count === 1) ? 1 : 0;
    const bNear = b.tier === 0 && ((b.tiers.find(x => x > b.count) || b.tiers[0]) - b.count === 1) ? 1 : 0;
    if ((b.tier > 0 ? 1 : 0) !== (a.tier > 0 ? 1 : 0)) return (b.tier > 0 ? 1 : 0) - (a.tier > 0 ? 1 : 0);
    if (bNear !== aNear) return bNear - aNear;
    return b.count - a.count;
  });
  for (const d of sortedDomains) {
    const nextBp = d.tiers.find(x => x > d.count) || d.tiers[d.tiers.length - 1];
    const isNear1 = d.tier === 0 && (nextBp - d.count === 1);
    if (isNear1) nearDomainIds.add(d.id);
    const dName = locDomainName(d);
    const dDesc = locDomainDesc(d);
    const totalMatchingUnits = boardState.computedUnits.filter(u => u.def.domains.includes(d.id)).length;
    const hasDupes = totalMatchingUnits > d.count;
    const row = document.createElement('div');
    row.className = `syn-row ${d.tier > 0 ? 'active' : isNear1 ? 'near-active' : ''}`;
    row.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:6px;">${getDomainIcon(d.id, d.color, 17)}${dName}</span>
      <span style="display:inline-flex;align-items:center;">
        ${hasDupes ? `<span class="syn-dupe-chip" title="${pick('同名神明不重複計算共鳴人數', 'Duplicate gods do not stack synergy count')}">${pick('同名不計', 'No dupes')}</span>` : ''}
        ${isNear1 ? `<span class="syn-near-chip">${pick('差1啟動', '1 more')}</span>` : ''}
        <span class="syn-badge" style="background:${d.tier > 0 ? d.color : '#6C5A55'}">${d.count}/${nextBp}</span>
      </span>
    `;
    const memberListHtml = DATA.units
      .filter(u => u.domains.includes(d.id))
      .map(u => {
        const on = deployedUnitIds.has(u.id);
        return `<span style="color:${on ? '#38D9A9' : '#B99E93'};font-weight:${on ? 900 : 700};">${on ? '✓ ' : ''}${locUnitName(u)}</span>`;
      }).join(' · ');
    row.addEventListener('mousemove', (e) => showTooltip(
      `<div style="color:${d.color};font-weight:900;font-size:13.5px;">${dName} (${d.count}/${nextBp} · ${d.tier > 0 ? pick(`T${d.tier} 啟動`, `Tier ${d.tier} Active`) : isNear1 ? pick('差 1 隻不同神明!', '1 Unique God Away!') : pick('未啟動', 'Inactive')})</div>
       <div style="margin-top:4px;">${dDesc}</div>
       <div style="margin-top:5px;padding-top:4px;border-top:1px solid #4A322C;font-size:10.5px;color:#FFD8A8;">${pick('※ 同名重複不計，需不同神明：', '※ Unique gods only (no dupes):')}</div>
       <div style="margin-top:2px;font-size:11px;line-height:1.45;">${memberListHtml}</div>`, e
    ));
    row.addEventListener('mouseleave', hideTooltip);
    synList.appendChild(row);
  }

  if (state.globalRelics.length > 0) {
    const relDiv = document.createElement('div');
    relDiv.style.marginTop = '4px';
    relDiv.innerHTML = `<div style="font-size:11px;font-weight:900;color:#FFD43B;margin-bottom:4px;">${t('relicsOwned', { n: state.globalRelics.length }, `已持有遺物 (${state.globalRelics.length})`)}</div>`;
    for (const rRaw of state.globalRelics) {
      const r = locSpoil(rRaw);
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
    for (const fRaw of boardState.activeFates) {
      const f = locFate(fRaw);
      const fp = document.createElement('div');
      fp.className = 'fate-pill';
      fp.style.marginBottom = '4px';
      fp.textContent = t('fateActive', { name: f.name }, `★ 宿命啟動：${f.name}`);
      fp.addEventListener('mousemove', (e) => showTooltip(`<div style="color:#FFD43B;font-weight:900;">${f.name}</div><div style="margin-top:4px;">${f.desc}</div><div style="margin-top:4px;color:#38D9A9;">${f.quote || ''}</div>`, e));
      fp.addEventListener('mouseleave', hideTooltip);
      fateEl.appendChild(fp);
    }
  } else if (showFate) {
    const ownedSet = new Set(boardState.computedUnits.map(u => u.def.id));
    const nearFateRaw = DATA.fates.find(f => f.require.filter(id => ownedSet.has(id)).length === f.require.length - 1) || DATA.fates[6];
    const nearFate = locFate(nearFateRaw);
    const names = nearFateRaw.require.map(id => locUnitName(DATA.unitsById[id]) || id).join(' + ');
    const fp = document.createElement('div');
    fp.className = 'fate-pill inactive';
    fp.textContent = t('fateHint', { names, name: nearFate.name }, `宿命提示：湊齊【${names}】觸發「${nearFate.name}」`);
    fp.addEventListener('mousemove', (e) => showTooltip(`<div style="color:#FFD43B;font-weight:900;">${nearFate.name}</div><div style="margin-top:4px;">${nearFate.desc}</div>`, e));
    fp.addEventListener('mouseleave', hideTooltip);
    fateEl.appendChild(fp);
  }

  // Center: 5×5 Astral Altar (with Terrain Tiles + Live Preview + Targeting Mode!)
  const gridEl = document.getElementById('altarGrid');
  gridEl.innerHTML = '';
  const deltaLayerEl = document.getElementById('altarDeltaLayer');
  if (deltaLayerEl) deltaLayerEl.innerHTML = '';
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
      const deltaPopRaw = state.cellDeltas[`${r},${c}`] || '';
      const deltaPopText = typeof deltaPopRaw === 'string' ? deltaPopRaw : (deltaPopRaw?.text || '');
      const deltaPopIsHub = !!(typeof deltaPopRaw === 'object' && deltaPopRaw?.isHub);
      const compForHub = slot ? statsMap.get(`${r},${c}`) : null;
      const inLinkCnt = slot ? getUnitIncomingCount(compForHub, r, c, boardState.links) : 0;
      const resMultVal = slot ? getUnitResonanceMult(compForHub, inLinkCnt) : 1;
      const isHubResonant = !locked && slot && inLinkCnt >= 2 && resMultVal > 1.01;

      cell.className = `cell ${locked ? 'locked' : ''} ${tileType ? `tile-${tileType}` : ''} ${slot ? 'occupied' : ''} ${isSel ? 'selected' : ''} ${isHubResonant ? 'hub-resonant' : ''} ${targetCls} ${tModeCls} ${isTutCellHi ? 'tut-highlight' : ''}`;

      const tileIco = tileType === 'nexus' ? UI_ICONS.terrainNexus(10) : tileType === 'abyss' ? UI_ICONS.terrainAbyss(10) : tileType === 'bastion' ? UI_ICONS.terrainBastion(10) : '';
      const tileLoc = tileType ? locTerrain(tileType, TERRAIN_META[tileType]) : null;
      const tileBadgeHtml = (!locked && tileType)
        ? `<div class="tile-tag ${TERRAIN_META[tileType].cls}" style="display:inline-flex;align-items:center;gap:2px;">${tileIco}${tileLoc.label}</div>` : '';

      if (locked) {
        cell.innerHTML = UI_ICONS.lock(24);
        cell.title = pick('升級祭壇解鎖此格', 'Upgrade Altar to unlock tile');
      } else if (slot) {
        const comp = compForHub;
        const buffCnt = comp?.breakdown?.conduitSources?.length || 0;
        const uName = locUnitName(def);
        cell.draggable = true;
        cell.innerHTML = `
          <div class="cell-top-stripe" style="background:${PANTHEON_COLORS[def.pantheon] || '#FFD43B'}"></div>
          ${tileBadgeHtml}
          ${isSel && !tileType ? '<div class="sel-arrow-badge"></div>' : ''}
          ${buffCnt > 0 ? `<div class="buff-count-badge">${pick(`+${buffCnt}導`, `+${buffCnt}▲`)}</div>` : ''}
          ${isHubResonant ? `<div class="hub-res-badge" title="${pick(`導流樞紐共鳴：${inLinkCnt} 條匯入導流，效果 ×${resMultVal.toFixed(2)}`, `Conduit Hub: ${inLinkCnt} incoming links, ×${resMultVal.toFixed(2)} resonance`)}">×${resMultVal.toFixed(2)}</div>` : ''}
          ${slot.star > 1 ? `<div class="star-tag">${'★'.repeat(slot.star)}</div>` : ''}
          <img class="cell-art" src="${getPortraitUrl(def.id)}" alt="${uName}" />
          <div class="cell-scrim"></div>
          <div class="cell-label">
            <div class="cell-name">${uName}${slot.engravings?.length ? ' ✦' : ''}</div>
            <div class="cell-stats">${def.isRelicTile ? pick('4向增幅', '4-Way Buff') : `${comp.atk} / ${comp.maxHp}`}</div>
          </div>
        `;
        if (deltaPopText && deltaLayerEl) {
          const pop = document.createElement('div');
          pop.className = `cell-delta-pop ${deltaPopIsHub ? 'hub-pop' : ''}`;
          pop.style.left = `${c * 108 + 48}px`;
          pop.style.top = `${r * 108 - 14}px`;
          pop.textContent = deltaPopText;
          deltaLayerEl.appendChild(pop);
        }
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
            if (!slot) showTooltip(`<div style="color:#FFD43B;font-weight:900;">${pick('祭壇特殊神脈格', 'Altar Leyline Tile')}</div><div style="margin-top:3px;">${tileLoc.desc}</div>`, e);
          });
          cell.addEventListener('mouseleave', hideTooltip);
        }
        cell.addEventListener('click', () => {
          if (state.targeting) {
            if (slot) handleTargetingClick(slot);
            else { state.targeting = null; renderAll(); }
            return;
          }
          if (slot) {
            // Clicking ANY occupied altar unit always selects & inspects it (drag-and-drop to swap!)
            state.selectedCell = [r, c]; state.selectedBench = null;
            renderAll();
          } else if (state.selectedBench !== null && state.bench[state.selectedBench]) {
            moveBenchToGrid(state.selectedBench, r, c);
          } else if (state.selectedCell && state.grid[state.selectedCell[0]][state.selectedCell[1]]) {
            moveOrSwap(state.selectedCell[0], state.selectedCell[1], r, c);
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
    insp.innerHTML = `<div class="info-card">${pick('點擊祭壇或備戰席單位檢視技能、增幅拆解、按 [R] 旋轉導流或出售。', 'Click any unit on the Altar or Bench to inspect abilities, conduit links, press [R] to rotate, or sell.')}</div>`;
  } else {
    const def = DATA.unitsById[selSlot.unitId];
    const uName = locUnitName(def);
    const uPan = locUnitPantheon(def);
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
      return `<span class="syn-badge" style="background:${dd.color}">${locDomainName(dd)}</span>`;
    }).join(' ');
    const refund = getSellRefund(selSlot, def);
    const tMeta = TIER_META[def.tier || 1] || TIER_META[1];
    const tLbl = locTierLabel(def.tier || 1, tMeta.label);
    const bonusAtkHtml = comp.breakdown?.bonusAtk > 0 ? `<span style="color:#40C057;font-size:11px;">(+${comp.breakdown.bonusAtk})</span>` : '';
    const selInCnt = (state.selectedBench === null && state.selectedCell)
      ? getUnitIncomingCount(comp, state.selectedCell[0], state.selectedCell[1], boardState.links)
      : 0;
    const selResMult = getUnitResonanceMult(comp, selInCnt);
    const hubResHtml = (selInCnt >= 2 && selResMult > 1.01)
      ? `<div style="margin-top:4px;"><span class="conduit-hub-pill" style="margin-left:0;">★ ${pick(`共鳴樞紐 ×${selResMult.toFixed(2)}（${selInCnt} 條匯入）`, `Conduit Hub ×${selResMult.toFixed(2)} (${selInCnt} incoming)`)}</span></div>`
      : '';
    const sourcesHtml = comp.breakdown?.conduitSources?.length
      ? `<div style="margin-top:4px;color:#38D9A9;font-size:11px;"><b>${pick('正接收導流：', 'Buffed by: ')}</b>${comp.breakdown.conduitSources.map(s => `${s.arrow || '✦'} ${s.fromName}`).join(' ')}</div>${hubResHtml}`
      : '';
    const engraveHtml = (selSlot.engravings?.length)
      ? `<div style="margin-top:4px;color:#FFD43B;font-size:11px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;"><b>${pick('已裝刻印：', 'Engravings: ')}</b>${selSlot.engravings.map(e => { const le = locSpoil(e); return `<span style="display:inline-flex;align-items:center;gap:2px;">${getItemIcon(le.id, le.color, 15)}${le.name}</span>`; }).join(' ')}</div>`
      : '';
    const tileHtml = comp.breakdown?.tileType
      ? `<div style="margin-top:4px;color:#74C0FC;font-size:11px;"><b>${pick('神脈格加成：', 'Leyline Tile: ')}</b>${locTerrain(comp.breakdown.tileType, TERRAIN_META[comp.breakdown.tileType]).desc}</div>`
      : '';

    const conduitMult = comp.conduitMult || (1 + (selSlot.star - 1) * 0.30);
    const shortConduit = formatShortConduitTag(def, conduitMult);
    const shieldCapNote = comp.breakdown?.shieldCapped
      ? `<span style="font-size:10.5px;color:#A5D8FF;" title="${pick('開戰護盾上限為最大生命的 78%', 'Starting Shield is capped at 78% Max HP')}">(${pick('上限', 'cap')})</span>`
      : '';
    const loreText = pick(`「${locUnitLore(def)}」`, `"${locUnitLore(def)}"`);
    const showLoreCard = state.waveIndex >= 1;
    insp.innerHTML = `
      <div class="inspector-portrait" title="${loreText.replace(/"/g, '&quot;')}">
        <img src="${getPortraitUrl(def.id)}" alt="${uName}" />
        <div class="inspector-portrait-overlay">
          <div>
            <div style="font-weight:900;font-size:18px;color:#FFD43B;text-shadow:0 2px 2px #000;">${uName} ${'★'.repeat(selSlot.star)}</div>
            <div style="font-size:11px;color:#FFF5EA;font-weight:800;">
              <span style="color:${tMeta.color}">${tLbl}</span> · ${uPan}${state.selectedBench !== null ? pick(' · 備戰席', ' · Bench') : ''}
            </div>
          </div>
          <div style="display:flex;gap:4px;">${domainPills}</div>
        </div>
      </div>
      <div class="stat-strip">
        <span style="color:#FFD43B">${UI_ICONS.atk(13)} ${comp.atk}${bonusAtkHtml}</span>
        <span style="color:#FF8787">${UI_ICONS.hp(13)} ${comp.maxHp}</span>
        <span style="color:#66D9E8">${UI_ICONS.spd(13)} ${comp.atkSpeed}</span>
        ${comp.shield > 0 ? `<span style="color:#74C0FC">${UI_ICONS.shield(13)} ${comp.shield}${shieldCapNote}</span>` : ''}
      </div>
      <div class="info-card">
        <div style="color:#38D9A9;font-weight:900;margin-bottom:2px;">${t('abilityHeader', {}, '神明固有技能')}</div>
        <div>${locUnitAbility(def) || pick('基礎神格作戰', 'Basic divine combatant')}</div>
      </div>
      <div class="info-card" style="display:flex;gap:9px;align-items:center;">
        ${renderDirCompassHtml(activeDirs, def.isRelicTile, true)}
        <div style="flex:1;">
          <div style="color:#FFD43B;font-weight:900;margin-bottom:3px;display:flex;flex-wrap:wrap;align-items:center;gap:5px;"><span>${t('conduitHeader', { dirs: activeDirs.map(getDirLabel).join(' ') }, `空間導流（${activeDirs.map(getDirLabel).join(' ')}）`)}</span><span class="conduit-chip-pill">${shortConduit}</span></div>
          <div>${formatConduitDesc(def, selSlot.rot || 0)}</div>
          ${sourcesHtml}${engraveHtml}${tileHtml}
        </div>
      </div>
      ${showLoreCard ? `<div class="info-card" style="color:#DFC9B8;font-size:11px;">${loreText}</div>` : ''}
      <div style="display:flex;gap:7px;margin-top:auto;position:sticky;bottom:0;background:var(--panel);padding-top:6px;flex-shrink:0;z-index:3;">
        ${state.selectedBench === null ? `<button class="btn-chunky ${isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'rotate' ? 'tut-highlight' : ''}" id="btnRotateUnit" style="flex:1;background:#265D94;border-color:#4DABF7;padding:7px;font-size:12px;">${UI_ICONS.rotate(13)} ${pick('旋轉 [R]', 'Rotate [R]')}</button>` : ''}
        <button class="btn-chunky" id="btnSellUnit" style="flex:1;background:#592224;border-color:#9E3A3E;color:#FFC9C9;padding:7px;font-size:12px;">${UI_ICONS.coin(13)} ${pick(`出售 +${refund}G [S]`, `Sell +${refund}G [S]`)}</button>
      </div>
    `;
    const rotBtn = document.getElementById('btnRotateUnit');
    if (rotBtn) rotBtn.onclick = rotateSelected;
    document.getElementById('btnSellUnit').onclick = sellSelected;
  }

  // Bottom: 4 or 5-Slot Structured Shop (with Merge-Ready & 1-Away Synergy Badges!)
  const shopEl = document.getElementById('shopCards');
  shopEl.className = `shop-cards ${state.shop.length >= 5 ? 'slots-5' : ''}`;
  shopEl.innerHTML = '';
  const altarFull = countPlaced() >= cfg.deployCap;
  const ownedMap = getOwnedCounts();

  const isShopAfford = (it) => {
    if (!it || it.sold || it.banished) return false;
    const d = DATA.unitsById[it.unitId];
    return state.gold >= getShopPrice(it, d);
  };
  let firstAffordableIdx = -1;
  if (isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy') {
    const deployedDomainIds = new Set();
    for (const u of boardState.computedUnits) {
      for (const domId of (u.def.domains || [])) deployedDomainIds.add(domId);
    }
    firstAffordableIdx = state.shop.findIndex(it => {
      if (!isShopAfford(it) || deployedUnitIds.has(it.unitId)) return false;
      const d = DATA.unitsById[it.unitId];
      return (d?.domains || []).some(domId => deployedDomainIds.has(domId));
    });
    if (firstAffordableIdx === -1) {
      firstAffordableIdx = state.shop.findIndex(it => isShopAfford(it) && !deployedUnitIds.has(it.unitId));
    }
  }
  if (firstAffordableIdx === -1) {
    firstAffordableIdx = state.shop.findIndex(isShopAfford);
  }

  state.shop.forEach((item, idx) => {
    const def = DATA.unitsById[item.unitId];
    const uName = locUnitName(def);
    const uPan = locUnitPantheon(def);
    const tMeta = TIER_META[def.tier || 1] || TIER_META[1];
    const tLbl = locTierLabel(def.tier || 1, tMeta.label);
    const price = getShopPrice(item, def);
    const cantAfford = state.gold < price;
    const ownedCount = ownedMap[def.id]?.[item.star || 1] || 0;
    const isMergeReady = !item.sold && !item.banished && ownedCount >= 2;
    const isNearSynergy = !item.sold && !item.banished && !deployedUnitIds.has(def.id) && def.domains.some(id => nearDomainIds.has(id));
    const isTutBuyHi = isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy' && idx === firstAffordableIdx;
    const card = document.createElement('div');
    card.className = `shop-card tier-${def.tier || 1} ${item.sold ? 'sold' : ''} ${item.banished ? 'banished' : ''} ${cantAfford && !item.sold && !item.banished ? 'unaffordable' : ''} ${item.star >= 2 ? 'two-star-offer' : ''} ${isTutBuyHi ? 'tut-highlight' : ''}`;

    const dTags = def.domains.map(id => {
      const dd = DATA.domains.find(x => x.id === id);
      return `<span class="syn-badge" style="background:${dd.color};font-size:10.5px;padding:1px 5px;">${locDomainName(dd)}</span>`;
    }).join(' ');
    const isBenchBuy = altarFull && !item.sold && !item.banished && !cantAfford && !isMergeReady;
    const buyBarTitle = isBenchBuy ? ` title="${pick('祭壇已滿，招募後將放入備戰席', 'Altar full — recruit to Bench')}"` : '';
    const buyLabel = item.banished ? pick('已封印', 'Banished')
      : item.sold ? pick('已招募', 'Owned')
      : cantAfford ? pick(`缺 ${price}G`, `Need ${price}G`)
      : isMergeReady ? pick(`升星 ${price}G`, `★ ${price}G`)
      : altarFull ? pick(`<span>入備戰</span><span>${price}G</span>`, `<span>${price}G</span><span>Bench</span>`)
      : `${price}G [${idx + 1}]`;

    const badgeLoc = locShopBadge(item.badge);
    const topBadgeHtml = isMergeReady
      ? `<div class="offer-tag merge-ready">${pick(`★ 買即升${'★'.repeat((item.star || 1) + 1)}!`, `★ Merge ${'★'.repeat((item.star || 1) + 1)}!`)}</div>`
      : (isNearSynergy
        ? `<div class="offer-tag synergy-near">${pick('神域 差1', '+1 Synergy!')}</div>`
        : (item.badge && !item.sold && !item.banished
          ? `<div class="offer-tag ${item.badge === '共鳴推薦' ? 'bias' : ''}">${item.star >= 2 ? '★★ ' : ''}${badgeLoc}</div>`
          : (ownedCount === 1 && !item.sold && !item.banished ? `<div class="offer-tag" style="background:#74C0FC;">${pick('持有 1/3', 'Own 1/3')}</div>` : '')));

    const statRowHtml = def.isRelicTile
      ? `<div class="shop-stat-row" style="color:#38D9A9;">${UI_ICONS.rift(12)} ${pick('四向神器發電格', '4-Way Relic Tile')}</div>`
      : `<div class="shop-stat-row">
           <span style="color:#FFD43B">${UI_ICONS.atk(12)} ${def.atk}</span>
           <span style="color:#FF8787">${UI_ICONS.hp(12)} ${def.hp}</span>
         </div>`;

    const hasBanishBtn = showBanish && !item.sold && !item.banished && state.banishLeft > 0;
    const isCompact5 = state.shop.length >= 5;
    const nameFontPx = isEn() ? (uName.length >= 11 ? 11.5 : 12.5) : (isCompact5 ? 12.5 : 14);
    const headerRowHtml = (isEn() || isCompact5)
      ? `<div style="padding-right:${hasBanishBtn ? 22 : 0}px;">
           <div style="font-size:${nameFontPx}px;font-weight:900;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${uName}</div>
           <div style="font-size:10.5px;font-weight:900;color:${PANTHEON_COLORS[def.pantheon]};margin-top:1px;">${uPan}</div>
         </div>`
      : `<div style="display:flex;align-items:center;gap:5px;padding-right:${hasBanishBtn ? 22 : 0}px;">
           <span style="font-size:14px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${uName}</span>
           <span style="font-size:10.5px;font-weight:900;color:${PANTHEON_COLORS[def.pantheon]};white-space:nowrap;">${uPan}</span>
         </div>`;

    card.innerHTML = `
      ${topBadgeHtml}
      ${hasBanishBtn ? `<button class="banish-btn" title="${pick('封印驅逐：本局不再出現（不補發新卡）', 'Banish: Remove this unit from the shop pool for this run')}">${pick('封', 'Ban')}</button>` : ''}
      <div class="shop-thumb"><img src="${getPortraitUrl(def.id)}" alt="${uName}" />${item.star >= 2 ? `<span class="shop-star-pill">${'★'.repeat(item.star)}</span>` : ''}<span class="tier-pill" style="background:${tMeta.color}">${tLbl}</span></div>
      <div class="shop-meta">
        <div>
          ${headerRowHtml}
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${dTags}</div>
        </div>
        ${statRowHtml}
        <div style="display:flex;align-items:center;gap:4px;">
          ${renderDirCompassHtml(def.conduitDirs, def.isRelicTile, false)}
          <div class="shop-buy-bar ${cantAfford && !item.sold ? 'cant-afford' : ''} ${isBenchBuy ? 'bench-buy' : ''}"${buyBarTitle} style="flex:1;">${buyLabel}</div>
        </div>
      </div>
    `;
    const bBtn = card.querySelector('.banish-btn');
    if (bBtn) bBtn.onclick = (e) => banishShopSlot(idx, e);
    card.addEventListener('mousemove', (e) => showTooltip(
      `<div style="color:${tMeta.color};font-weight:900;">[${tLbl}] ${uName} ${'★'.repeat(item.star || 1)} (${uPan})</div>
       <div style="margin-top:4px;color:#38D9A9;">${locUnitAbility(def)}</div>
       <div style="margin-top:4px;"><b>${pick('導流：', 'Conduit: ')}</b>${formatConduitDesc(def, 0)}</div>
       <div style="margin-top:4px;color:#DFC9B8;">${pick(`攻 ${def.atk} · 血 ${def.hp} · 速 ${def.atkSpeed}`, `ATK ${def.atk} · HP ${def.hp} · SPD ${def.atkSpeed}`)}</div>`, e
    ));
    card.addEventListener('mouseleave', hideTooltip);
    card.onclick = () => buyShopSlot(idx);
    shopEl.appendChild(card);
  });

  // Bottom: 5-Slot Bidirectional Reserve Bench (Task 010A UX Fix #2: Stronger Bench Unit Swap Nudge!)
  const benchGrid = document.getElementById('benchGrid');
  const benchHint = getBenchUpgradeHint();
  const benchTitleEl = document.getElementById('benchTitle');
  if (benchTitleEl) {
    if (benchHint.indices.size > 0) {
      benchTitleEl.textContent = t('benchUpgradeTitle', {}, '備戰席 · ▲ 有強神可拖曳換上陣！');
      benchTitleEl.style.color = '#FFD43B';
    } else {
      benchTitleEl.textContent = t('benchTitle', {}, '備戰席 (可雙向拖曳)');
      benchTitleEl.style.color = '#DFC9B8';
    }
  }
  document.getElementById('benchCount').textContent = `${state.bench.filter(Boolean).length}/${BENCH_SIZE}`;
  benchGrid.innerHTML = '';
  state.bench.forEach((bSlot, i) => {
    const el = document.createElement('div');
    const bDef = bSlot ? DATA.unitsById[bSlot.unitId] : null;
    const bName = bDef ? locUnitName(bDef) : '';
    const validTarget = state.targeting && bSlot && (
      (state.targeting.type === 'duplicator' && bSlot.star < 3) ||
      (state.targeting.type === 'engrave' && !bDef.isRelicTile)
    );
    const isTutBenchHi = isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'place' && !state.tutAutoDeployedCell && !!bSlot;
    const isUpgradeSwap = benchHint.indices.has(i) && !state.targeting;
    el.className = `bench-slot ${bSlot ? 'occupied' : ''} ${state.selectedBench === i ? 'selected' : ''} ${validTarget ? 'target-valid' : ''} ${isTutBenchHi ? 'tut-highlight' : ''} ${isUpgradeSwap ? 'bench-upgrade-hint' : ''}`;
    if (bSlot) {
      el.draggable = true;
      el.innerHTML = `
        <img class="cell-art" src="${getPortraitUrl(bDef.id)}" alt="${bName}" />
        <div class="cell-scrim"></div>
        ${isUpgradeSwap ? `<div class="bench-swap-badge">${t('benchSwapTag', {}, '▲上陣')}</div>` : ''}
        ${bSlot.star > 1 ? `<div class="star-tag" style="font-size:10px;top:${isUpgradeSwap ? 17 : 3}px;right:3px;">${'★'.repeat(bSlot.star)}</div>` : ''}
        <div class="cell-label"><div class="cell-name" style="font-size:10.5px;">${bName}${bSlot.engravings?.length ? '✦' : ''}</div></div>
      `;
      el.addEventListener('dragstart', () => { state.dragSource = { type: 'bench', i }; });
      el.addEventListener('dragend', () => { state.dragSource = null; state.hoverPreview = null; renderConduitSvg(); });
      el.onclick = () => {
        if (state.targeting) { handleTargetingClick(bSlot); return; }
        // Clicking ANY occupied bench unit always selects & inspects it (drag-and-drop to swap!)
        state.selectedBench = i; state.selectedCell = null;
        renderAll();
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
  freezeBtn.textContent = state.shopFrozen ? t('freezeOn', {}, '凍結:開 [F]') : t('freezeOff', {}, '凍結:關 [F]');

  const fightBtn = document.getElementById('btnFight');
  fightBtn.classList.toggle('tut-highlight', isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'fight');

  renderTutGuideBar();
  saveActiveRun();
}

function renderConduitSvg() {
  const svg = document.getElementById('conduitSvg');
  const cellCenter = (i) => i * 108 + 48;
  const defsHtml = `<defs><filter id="conduitGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.0" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  const dimParts = [];
  const bridgeParts = [];
  const activeParts = [];
  const selectedParts = [];

  // Count incoming active conduits per cell so Hub-Resonant targets (>= 2) run faster with twin orbs
  const incomingCounts = new Map();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = state.grid[r][c];
      if (!slot) continue;
      const def = DATA.unitsById[slot.unitId];
      for (const dir of getRotatedDirs(def?.conduitDirs || [], slot.rot || 0)) {
        const [dr, dc] = DIR_OFFSETS[dir];
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && state.grid[nr][nc]) {
          const k = `${nr},${nc}`;
          incomingCounts.set(k, (incomingCounts.get(k) || 0) + 1);
        }
      }
    }
  }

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
        const laneShift = isMutual ? 14 : 0;
        const ox = -dr * laneShift;
        const oy = dc * laneShift;

        const baseX = cx + dc * 46 + ox;
        const baseY = cy + dr * 46 + oy;
        const tipX = cx + dc * (hasTarget ? 60 : 57) + ox;
        const tipY = cy + dr * (hasTarget ? 60 : 57) + oy;
        const px = -dr * (isSelectedSource ? 9.5 : 8);
        const py = dc * (isSelectedSource ? 9.5 : 8);
        const p1 = `${baseX + px},${baseY + py}`;
        const p2 = `${baseX - px},${baseY - py}`;
        const tip = `${tipX},${tipY}`;

        if (hasTarget) {
          const targetIncoming = incomingCounts.get(`${nr},${nc}`) || 0;
          const isHubTarget = targetIncoming >= 2;
          const bx1 = cx + dc * 42 + ox;
          const by1 = cy + dr * 42 + oy;
          const bx2 = cx + dc * 66 + ox;
          const by2 = cy + dr * 66 + oy;
          const orbDur = isHubTarget ? '0.6s' : '0.95s';
          const flowCls = isHubTarget ? 'conduit-flow-line hub-fast' : 'conduit-flow-line';
          const motionPath = `M ${bx1},${by1} L ${bx2},${by2}`;
          bridgeParts.push(
            `<line x1="${bx1}" y1="${by1}" x2="${bx2}" y2="${by2}" stroke="${activeColor}" stroke-width="${isHubTarget ? 3.8 : 3.2}" stroke-linecap="round" stroke-opacity="0.92" filter="url(#conduitGlow)" class="${flowCls}"/>`
          );
          const orb1 = `<circle r="3.2" fill="#FFFDF2" stroke="${activeColor}" stroke-width="1.3" filter="url(#conduitGlow)"><animateMotion dur="${orbDur}" repeatCount="indefinite" path="${motionPath}"/></circle>`;
          const orb2 = isHubTarget
            ? `<circle r="3.2" fill="#FFFDF2" stroke="${activeColor}" stroke-width="1.3" filter="url(#conduitGlow)"><animateMotion dur="0.6s" begin="0.3s" repeatCount="indefinite" path="${motionPath}"/></circle>`
            : '';
          bridgeParts.push(orb1, orb2);
          const poly = `<polygon points="${p1} ${p2} ${tip}" fill="${activeColor}" stroke="#140B0C" stroke-width="3" stroke-linejoin="round" style="filter:drop-shadow(0 0 5px ${activeColor});"/>`;
          if (isSelectedSource) selectedParts.push(poly);
          else activeParts.push(poly);
        } else if (inBounds && !lockedTarget) {
          const fill = isSelectedSource ? '#E0A948' : '#7A5B32';
          const opacity = isSelectedSource ? '0.92' : '0.82';
          dimParts.push(
            `<polygon points="${p1} ${p2} ${tip}" fill="${fill}" fill-opacity="${opacity}" stroke="#140B0C" stroke-width="2.4" stroke-linejoin="round"/>`
          );
        } else if (inBounds && lockedTarget) {
          // Wasted arrow pointing into a locked tile: dim grey + dashed crimson warning!
          dimParts.push(
            `<polygon points="${p1} ${p2} ${tip}" fill="#3A2828" fill-opacity="${isSelectedSource ? '0.72' : '0.42'}" stroke="${isSelectedSource ? '#FF6B6B' : '#6B4242'}" stroke-width="2.2" stroke-dasharray="3 2" stroke-linejoin="round"/>`
          );
          if (isSelectedSource) {
            selectedParts.push(
              `<g><circle cx="${tipX}" cy="${tipY}" r="7" fill="#140B0C" stroke="#FF6B6B" stroke-width="1.8"/><text x="${tipX}" y="${tipY + 3.5}" text-anchor="middle" fill="#FF6B6B" font-size="10" font-weight="900">×</text></g>`
            );
          }
        } else {
          // Wasted arrow pointing off-board: dim red dashed warning!
          const edgeTipX = cx + dc * 53;
          const edgeTipY = cy + dr * 53;
          dimParts.push(
            `<polygon points="${baseX + px * 0.72},${baseY + py * 0.72} ${baseX - px * 0.72},${baseY - py * 0.72} ${edgeTipX},${edgeTipY}" fill="#4A2424" fill-opacity="${isSelectedSource ? '0.75' : '0.5'}" stroke="${isSelectedSource ? '#FF6B6B' : '#6B3030'}" stroke-width="2" stroke-dasharray="3 2" stroke-linejoin="round"/>`
          );
          if (isSelectedSource) {
            selectedParts.push(
              `<g><circle cx="${edgeTipX}" cy="${edgeTipY}" r="6.5" fill="#140B0C" stroke="#FF6B6B" stroke-width="1.8"/><text x="${edgeTipX}" y="${edgeTipY + 3.5}" text-anchor="middle" fill="#FF6B6B" font-size="10" font-weight="900">×</text></g>`
            );
          }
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
      const sx = cx + dc * 46, sy = cy + dr * 46;
      const ex = cx + dc * 62, ey = cy + dr * 62;
      selectedParts.push(
        `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="#38D9A9" stroke-width="5" stroke-linecap="round" class="conduit-flow-line"/>`
      );
    }
  }

  // Strict z-order: defs -> dim/wasted arrows -> glowing bridges & orbs -> active chevrons -> selected chevrons & warnings!
  svg.innerHTML = defsHtml + [...dimParts, ...bridgeParts, ...activeParts, ...selectedParts].join('');

  // Update clean zero-overlap Live Selected Conduit Readout Bar directly above the 5×5 grid!
  const bar = document.getElementById('altarConduitBar');
  if (bar) {
    let sr, sc, def, rot;
    if (state.hoverPreview) {
      ({ r: sr, c: sc, def, rot } = state.hoverPreview);
    } else if (state.selectedCell) {
      [sr, sc] = state.selectedCell;
      const s = state.grid[sr]?.[sc];
      if (s) { def = DATA.unitsById[s.unitId]; rot = s.rot || 0; }
    }
    if (def) {
      const dirs = getRotatedDirs(def.conduitDirs || [], rot);
      let linkedNames = [];
      let wastedCnt = 0;
      for (const dir of dirs) {
        const [dr, dc] = DIR_OFFSETS[dir];
        const nr = sr + dr, nc = sc + dc;
        const inB = nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE;
        if (!inB || isCellLocked(nr, nc, state.altarLevel)) wastedCnt++;
        else if (state.grid[nr][nc]) linkedNames.push(locUnitName(DATA.unitsById[state.grid[nr][nc].unitId]));
      }
      const selSlotObj = state.grid[sr]?.[sc];
      const boardSnap = getCurrentBoardState();
      const compUnit = boardSnap.computedUnits.find(u => u.r === sr && u.c === sc);
      const mult = compUnit?.conduitMult || (selSlotObj ? (1 + ((selSlotObj.star || 1) - 1) * 0.30) * (state.altarTiles[`${sr},${sc}`] === 'nexus' ? 1.5 : 1.0) : 1);
      const tag = formatShortConduitTag(def, mult);
      const uName = locUnitName(def);
      const selInCnt = (!state.hoverPreview && selSlotObj)
        ? getUnitIncomingCount(compUnit, sr, sc, boardSnap.links)
        : 0;
      const selResMult = getUnitResonanceMult(compUnit, selInCnt);
      const hubChipHtml = (selInCnt >= 2 && selResMult > 1.01)
        ? `<span class="conduit-hub-pill">★ ${pick(`樞紐 ×${selResMult.toFixed(2)}`, `HUB ×${selResMult.toFixed(2)}`)} (${selInCnt}→)</span>`
        : '';
      if (linkedNames.length > 0) {
        bar.className = 'altar-conduit-bar linked';
        const targets = linkedNames.join('、');
        const targetsEn = linkedNames.join(', ');
        bar.innerHTML = `${pick(`✦ → ${targets}：${tag}`, `✦ → ${targetsEn}: ${tag}`)}${hubChipHtml}`;
      } else {
        bar.className = 'altar-conduit-bar unlinked';
        const warnTxt = wastedCnt > 0
          ? pick(`⚠ 指向鎖定／空位 · 按 [R] 旋轉`, `⚠ Aimed at Locked/Empty · Press [R]`)
          : pick(`⚠ 未指向隊友 · 按 [R] 旋轉`, `⚠ No Ally Linked · Press [R]`);
        bar.innerHTML = `${warnTxt}${hubChipHtml}`;
      }
    } else {
      bar.className = 'altar-conduit-bar idle';
      bar.textContent = '';
    }
  }
}

// ============================================================================
// FIGMA SCREEN 01 (TITLE), SCREEN 02 (AVATAR), SCREEN 03 (MAP), SCREEN 09 (CODEX)
// ============================================================================
function showTitleScreen() {
  stopBattle();
  hideToast();
  applyStaticI18n();
  document.getElementById('modalOverlay').classList.remove('show');
  document.getElementById('sandboxBar').classList.remove('show');
  const contBtn = document.getElementById('btnTitleContinue');
  contBtn.style.display = state.runStarted ? 'block' : 'none';
  if (state.runStarted) {
    const av = locAvatar(AVATARS.find(a => a.id === state.avatarId) || AVATARS[0]);
    const wNum = Math.min(DATA.waves.length || 4, state.waveIndex + 1);
    contBtn.textContent = t('btnTitleContinue', { wave: wNum, max: DATA.waves.length || 4, avatar: av.name }, `▶ 繼續當前遠征（Wave ${wNum}/4 · ${av.name}）`);
  }
  const skipBtn = document.getElementById('btnTitleSkipTut');
  if (skipBtn) skipBtn.style.display = isTutRunActive() ? 'block' : 'none';
  const fbBtn = document.getElementById('btnTitleFeedback');
  if (fbBtn) fbBtn.style.display = getFeedbackFormUrl() ? 'block' : 'none';
  const metaEl = document.getElementById('titleMetaStrip');
  if (metaEl) {
    const meta = loadMetaStats();
    const totalUnits = DATA.units.length || 26;
    if (meta.discovered.length > 0 || meta.cthulhuKills > 0) {
      metaEl.innerHTML = `
        <span class="title-meta-pill">${pick(`❖ 圖鑑收集 ${meta.discovered.length}/${totalUnits}`, `❖ Codex ${meta.discovered.length}/${totalUnits}`)}</span>
        ${meta.cthulhuKills > 0 ? `<span class="title-meta-pill gold">${pick(`★ 逆弒克蘇魯 ×${meta.cthulhuKills}`, `★ Cthulhu Slain ×${meta.cthulhuKills}`)}</span>` : ''}
        ${meta.endings.length > 0 ? `<span class="title-meta-pill gold">${pick(`✦ 結局解鎖 ${meta.endings.length}/3`, `✦ Endings ${meta.endings.length}/3`)}</span>` : ''}
      `;
      metaEl.classList.add('show');
    } else {
      metaEl.classList.remove('show');
    }
  }
  document.getElementById('titleScreen').classList.add('show');
  renderTutGuideBar();
}

function showSettingsModal(fromTitle = false) {
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  const prefs = loadGamePrefs();
  const defSpd = prefs.defaultBattleSpeed || 1;
  const curLang = getLang();
  card.innerHTML = `
    <div style="text-align:left;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h2 style="color:#FFD43B;margin:0;font-size:21px;">${UI_ICONS.gear(18)} ${t('settingsTitle', {}, '音效、氛圍 BGM 與遊戲設定')}</h2>
        <button class="btn-chunky" id="btnCloseSettings" style="background:#5C3A33;padding:6px 16px;font-size:12.5px;">${t('closeEsc', {}, '關閉 [ESC]')}</button>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">${t('settingsLangTitle', {}, '顯示語言 / Language')}</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${t('settingsLangDesc', {}, '即時切換繁體中文或英文介面（含所有神明與技能說明）')}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn-chunky set-lang-btn" data-lang="zh-TW" style="background:${curLang === 'zh-TW' ? '#FFD43B' : '#4A302B'};color:${curLang === 'zh-TW' ? '#140B0C' : '#FFF'};padding:5px 12px;font-size:12px;">繁體中文</button>
          <button class="btn-chunky set-lang-btn" data-lang="en" style="background:${curLang === 'en' ? '#FFD43B' : '#4A302B'};color:${curLang === 'en' ? '#140B0C' : '#FFF'};padding:5px 12px;font-size:12px;">English</button>
        </div>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">${t('settingsBgmTitle', {}, '背景氛圍音樂（暗黑星界 BGM）')}</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${t('settingsBgmDesc', {}, '純程序化輕量氛圍音景，免外部音檔')}</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn-chunky" id="setBgmToggle" style="background:${sfx.bgmEnabled ? '#2B8A3E' : '#5C3A33'};padding:5px 12px;font-size:12px;">${sfx.bgmEnabled ? t('settingsOn', {}, '開啟') : t('settingsOff', {}, '關閉')}</button>
          <input type="range" id="setBgmSlider" min="0" max="100" value="${Math.round(sfx.bgmVolume * 100)}" />
          <span id="setBgmVal" style="width:36px;text-align:right;font-weight:900;color:#FFD43B;">${Math.round(sfx.bgmVolume * 100)}%</span>
        </div>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">${t('settingsSfxTitle', {}, '戰鬥與操作音效（SFX）')}</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${t('settingsSfxDesc', {}, '點擊、旋轉導流、合星、暴擊與星象音效')}</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn-chunky" id="setSfxTest" style="background:#339AF0;padding:5px 12px;font-size:12px;">${t('settingsTest', {}, '試聽')}</button>
          <input type="range" id="setSfxSlider" min="0" max="100" value="${Math.round(sfx.sfxVolume * 100)}" />
          <span id="setSfxVal" style="width:36px;text-align:right;font-weight:900;color:#FFD43B;">${Math.round(sfx.sfxVolume * 100)}%</span>
        </div>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">${t('settingsSpeedTitle', {}, '預設戰鬥倍速（非教學局生效）')}</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${t('settingsSpeedDesc', {}, '教學局第一場自動維持 1x 便於觀察')}</div>
        </div>
        <div style="display:flex;gap:6px;">
          ${[1, 2, 3].map(s => `<button class="btn-chunky set-spd-btn" data-spd="${s}" style="background:${defSpd === s ? '#FFD43B' : '#4A302B'};color:${defSpd === s ? '#140B0C' : '#FFF'};padding:5px 14px;font-size:12.5px;">${s}x</button>`).join('')}
        </div>
      </div>
      <div class="settings-row">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">${t('settingsTutTitle', {}, '新手引導教學狀態')}</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${isTutorialCompleted() ? t('settingsTutDone', {}, '已完成（目前所有系統皆為全開放狀態）') : t('settingsTutActive', {}, '進行中（Run 1 漸進式引導）')}</div>
        </div>
        <button class="btn-chunky" id="setToggleTut" style="background:#7950F2;padding:6px 14px;font-size:12px;">${isTutorialCompleted() ? t('settingsTutReset', {}, '重啟 Run 1 教學') : t('settingsTutSkip', {}, '跳過教學（全開放）')}</button>
      </div>
      <div class="settings-row" style="margin-bottom:0;">
        <div>
          <div style="font-weight:900;color:#FFF5EA;">${pick('戰前／戰後劇情對白', 'Pre/Post-Battle Story Beats')}</div>
          <div style="font-size:11.5px;color:#DFC9B8;">${loadSeenStories().skipAll ? pick('目前已設為跳過（可重設再次觀看）', 'Currently skipped (reset to replay)') : pick('僅於首次遭遇章節自動播放', 'Auto-plays on first encounter per chapter')}</div>
        </div>
        <button class="btn-chunky" id="setResetStory" style="background:#3B251D;border-color:#C99A3B;color:#FFE066;padding:6px 14px;font-size:12px;">${pick('重播劇情', 'Reset Story')}</button>
      </div>
    </div>
  `;
  modal.classList.add('show');
  renderTutGuideBar();
  const closeFn = () => {
    modal.classList.remove('show');
    if (fromTitle) showTitleScreen();
    renderTutGuideBar();
  };
  document.getElementById('btnCloseSettings').onclick = closeFn;
  card.querySelectorAll('.set-lang-btn').forEach(btn => {
    btn.onclick = () => {
      setLang(btn.dataset.lang);
      applyStaticI18n();
      renderAll();
      showSettingsModal(fromTitle);
    };
  });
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
      document.getElementById('btnSpeed').textContent = t('speedBtn', { spd }, `倍速：${spd}x [X]`);
      showSettingsModal(fromTitle);
    };
  });
  document.getElementById('setToggleTut').onclick = () => {
    if (isTutorialCompleted()) {
      resetTutorialState();
      showToast(pick('已重設為 Run 1 漸進教學（開新局生效）', 'Tutorial reset to Run 1 onboarding (applies on new run)'), true);
    } else {
      markTutorialCompleted(true, true);
    }
    showSettingsModal(fromTitle);
  };
  document.getElementById('setResetStory').onclick = () => {
    resetSeenStories();
    showToast(pick('★ 已重設劇情紀錄，下次進入章節將重新播放！', '★ Story log reset—dialogue will replay on next encounter!'), true);
    showSettingsModal(fromTitle);
  };
}

function showStoryPrologue() {
  document.getElementById('titleScreen').classList.remove('show');
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  const pacts = countCompletedPacts();
  const eclUnlocked = isEclipseUnlocked();
  let selectedEclipse = eclUnlocked ? (state.eclipseLevel >= 1 ? 1 : 0) : 0;
  const eclChipHtml = eclUnlocked
    ? `<button type="button" class="eclipse-toggle-chip ${selectedEclipse >= 1 ? 'active' : ''}" id="btnEclipseToggle"></button>`
    : `<span class="eclipse-locked-pill">${pick('🔒 日蝕 +1 — 通關第 4 波一次解鎖', '🔒 Eclipse +1 — Clear Wave 4 once to unlock')}</span>`;
  const skipTutBtnHtml = isTutRunActive()
    ? `<button class="btn-chunky" id="btnPrologueSkipTut" style="background:#3B251D;border-color:#FFD43B;color:#FFD43B;padding:5px 12px;font-size:12px;">${pick('⏭ 跳過教學（全開放）', '⏭ Skip Tutorial')}</button>`
    : '';
  card.innerHTML = `
    <div style="text-align:left;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="font-size:11.5px;color:#38D9A9;font-weight:900;letter-spacing:2px;">${pick('PANTHEON ECLIPSE · 選擇星使化身', 'PANTHEON ECLIPSE · CHOOSE YOUR VESSEL')}</div>
        <div style="display:flex;gap:8px;">
          ${skipTutBtnHtml}
          <button class="btn-chunky" id="btnBackTitle" style="background:#5C3A33;padding:5px 14px;font-size:12px;">${pick('← 返回標題', '← Back')}</button>
        </div>
      </div>
      <h1 style="color:#FFD43B;font-size:26px;margin:4px 0 8px;">${pick('神蝕：逆弒拉萊耶', 'PANTHEON ECLIPSE')}</h1>
      <p style="color:#FFF5EA;font-size:13px;line-height:1.65;margin:0 0 12px;">
        ${pick(
          '你曾在拉萊耶的夢境中被捏塑為吞神之器——直到奧林匹斯廢墟裡那一縷<b>普羅米修斯殘火</b>，燒斷了克蘇魯貫穿你脊骨的奴役觸鬚。選擇你的覺醒化身，在 5×5 星界祭壇上（按 <b>[R]</b> 可旋轉導流方向）踏過希臘、北歐與埃及，親手逆弒你的造物主！',
          'Shaped in R\'lyeh as Cthulhu\'s god-eating husk, a stolen spark of <b>Prometheus\'s Fire</b> burned off your abyssal chains. Pick your Herald Vessel, rotate gods on a <b>5×5 Astral Altar ([R])</b> across Olympus, Asgard, and Duat, and slay your creator!'
        )}
        ${pacts > 0 ? `<br/><span style="color:#38D9A9;font-weight:900;">${pick(`✦ 已繼承跨局星使秘契 ×${pacts}（全隊永久暴擊 +${pacts * 5}%）`, `✦ Inherited Meta Pacts ×${pacts} (Permanent Team Crit +${pacts * 5}%)`)}</span>` : ''}
      </p>
      <div class="eclipse-header-row">
        <div style="font-size:12px;font-weight:900;color:#FFD43B;">${pick('選擇本局星使化身（決定起始陣容與 [SPACE] 專屬干預技）：', 'Choose your Herald Vessel (determines starting lineup & [SPACE] active skill):')}</div>
        ${eclChipHtml}
      </div>
      <div class="spoils-grid">
        ${AVATARS.map(avRaw => {
          const av = locAvatar(avRaw);
          return `
          <div class="spoil-card" data-av="${av.id}" style="border-color:${av.color};padding:12px;">
            <div style="display:flex;gap:10px;align-items:center;">
              <img src="${getPortraitUrl(av.portrait)}" style="width:54px;height:54px;border-radius:10px;border:2.5px solid #140B0C;object-fit:cover;" />
              <div>
                <div style="font-size:10px;color:${av.color};font-weight:900;">${av.title}</div>
                <div style="font-size:16px;font-weight:900;color:#FFF;">${av.name}</div>
              </div>
            </div>
            <div style="font-size:11.5px;color:#FFF5EA;line-height:1.45;">
              <b style="color:${av.color};">[SPACE] ${av.snapName}</b>: ${av.snapDesc}
            </div>
            <div style="font-size:11px;color:#DFC9B8;">${pick('開局：', 'Starters: ')}${av.starter.map(id => locUnitName(DATA.unitsById[id]) || id).join(' + ')}</div>
            <div class="shop-buy-bar" style="background:${av.color}">${pick('以此化身出征', 'Begin Expedition')}</div>
          </div>`;
        }).join('')}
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
  const eclBtn = document.getElementById('btnEclipseToggle');
  if (eclBtn) {
    const syncEclChip = () => {
      eclBtn.classList.toggle('active', selectedEclipse >= 1);
      eclBtn.textContent = selectedEclipse >= 1
        ? pick('✦ ECLIPSE +1 (敵HP×1.25 · 敵ATK×1.18 · 變陣 · +4G)', '✦ ECLIPSE +1 (Enemy HP×1.25 · ATK×1.18 · Mix · +4G)')
        : pick('NORMAL ↔ ECLIPSE +1 (敵HP×1.25 · 敵ATK×1.18 · 變陣 · +4G)', 'NORMAL ↔ ECLIPSE +1 (HP×1.25 · ATK×1.18 · Mix · +4G)');
    };
    syncEclChip();
    eclBtn.onclick = () => {
      sfx.ensure();
      sfx.playDrop();
      selectedEclipse = selectedEclipse >= 1 ? 0 : 1;
      syncEclChip();
    };
  }
  card.querySelectorAll('[data-av]').forEach(el => {
    el.onclick = () => {
      sfx.ensure();
      sfx.playMerge();
      state.runStarted = true;
      initNewRun(el.dataset.av, { eclipseLevel: selectedEclipse });
      if (isTutRunActive()) {
        // Task 006 UX: Run 1 enters Altar Prep directly (saves 1 click-tax layer in first 60s!);
        // World Map dramatically reveals after beating Wave 1!
        modal.classList.remove('show');
        renderAll();
      } else {
        showCampaignMap(null, pick(
          '遠征啟程！單擊發光的【主線島嶼】進入星界祭壇整軍，或先闖入發光【支線裂隙】收服強力神明！',
          'Expedition launched! Click the glowing Main Node to prep on the Altar, or enter a Side Rift for bonus relics!'
        ));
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
      <h2 style="color:#FFD43B;margin:0;">${pick('2 格微型支線裂隙（逐域解鎖・跨局連續劇）', '2-Node Side Rifts (Cross-Run Story)')}</h2>
      <button class="btn-chunky" id="btnCloseBr" style="background:#5C3A33;padding:6px 16px;">${pick('返回祭壇 [ESC]', 'Return to Altar [ESC]')}</button>
    </div>
    <p style="font-size:12px;color:#DFC9B8;margin:0 0 10px;text-align:left;">${pick('支線嚴格綁定「已踏足神域」，每條跨局永久紀錄 1/3 → 3/3 劇情進度，完結 3/3 將永久解鎖跨局星使秘契（全隊暴擊 +5%）！', 'Each rift unlocks with its realm and saves 1/3 → 3/3 progress across runs. Finish 3/3 to permanently unlock a +5% team Crit pact!')}</p>
    ${DATA.sideBranches.map(brRaw => {
      const br = locBranch(brRaw);
      const unlocked = state.unlockedRealms.has(br.realm);
      const doneCount = prog[br.id] || 0;
      const step = Math.min(3, doneCount + 1);
      const doneThisRun = state.completedBranchesThisRun.has(br.id);
      const statusText = !unlocked ? pick('未踏足該神域（鎖定）', 'Realm Locked') : doneThisRun ? pick('本局已完成', 'Completed') : pick('踏入裂隙 →', 'Enter Rift →');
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
      if (!state.unlockedRealms.has(br.realm)) { sfx.playReject(); showToast(pick('尚未踏足該神域！請推進主線波次後解鎖。', 'Realm not unlocked yet! Advance main waves to unlock.')); return; }
      if (state.completedBranchesThisRun.has(br.id)) { sfx.playReject(); showToast(pick('本局已完成此支線裂隙！', 'Already cleared this Side Rift this run!')); return; }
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
    recordDiscoveredUnits([br.unlockUnitId]);
    const uDef = DATA.unitsById[br.unlockUnitId];
    const uName = locUnitName(uDef);
    const star = br.rewardUnitStar || 2;
    const rewardObj = { unitId: br.unlockUnitId, star, rot: 0, engravings: [] };
    const empty = countPlaced() < getAltarConfig(state.altarLevel).deployCap ? findEmptyUnlockedCell() : null;
    if (empty) {
      state.grid[empty[0]][empty[1]] = rewardObj;
      unitMsg = pick(`與 ${'★'.repeat(star)} ${uName}`, ` + ${'★'.repeat(star)} ${uName}`);
      tryAutoMerge(br.unlockUnitId);
    } else {
      const fb = state.bench.findIndex(b => !b);
      if (fb !== -1) {
        state.bench[fb] = rewardObj;
        unitMsg = pick(`與 ${'★'.repeat(star)} ${uName}（入備戰席）`, ` + ${'★'.repeat(star)} ${uName} (Bench)`);
        tryAutoMerge(br.unlockUnitId);
      } else if (atomicDirectMerge(br.unlockUnitId, star, rewardObj)) {
        unitMsg = pick(`與 ${'★'.repeat(star)} ${uName}（滿席直合升星！）`, ` + ${'★'.repeat(star)} ${uName} (Auto-Merged!)`);
      } else {
        state.gold += 12;
        unitMsg = pick('（席位已滿折現 +12G）', ' (Full slots -> +12G)');
      }
    }
  }
  const lBr = locBranch(br);
  const pactNote = newStep === 3 ? pick(' · 【已締結永久跨局秘契！】', ' · [Permanent Meta Pact Sealed!]') : '';
  renderAll();
  const rewardBanner = `★ ${pick(`獲得【${lBr.rewardRelic.name}】${unitMsg} · 進度 ${newStep}/3${pactNote}`, `Gained [${lBr.rewardRelic.name}]${unitMsg} · Progress ${newStep}/3${pactNote}`)}`;
  showStoryBeatModal(`br_${br.id}_post`, null, {
    forceShow: true,
    rewardHtml: rewardBanner,
    ctaZh: '收下誓約並返回祭壇',
    ctaEn: 'Accept & Return to Altar',
  });
}

function openSideBranchChapter(brRaw) {
  const br = locBranch(brRaw);
  const prog = loadQuestProgress();
  const idx = Math.min(2, prog[br.id] || 0);
  const chap = br.chapters[idx];
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');

  const titleColor = (br.color === '#7950F2' || br.color === '#6741D9' || br.color === '#845EF7') ? '#D0BFFF' : br.color;
  card.innerHTML = `
    <div style="display:flex;gap:20px;text-align:left;">
      <img src="${getPortraitUrl(br.portrait)}" style="width:200px;height:200px;border-radius:14px;border:4px solid #140B0C;object-fit:cover;flex-shrink:0;" />
      <div style="flex:1;">
        <div style="font-size:12.5px;color:${titleColor};font-weight:900;">${br.name} · ${chap.title}</div>
        <p style="font-size:13.5px;color:#FFF5EA;line-height:1.65;margin:8px 0 12px;">${chap.dialogue}</p>
        ${(br.choices || []).map((ch, i) => `
          <button class="choice-btn" data-ch="${i}" style="border-color:${br.color};">
            <div style="font-weight:900;color:#FFD43B;">${ch.label}</div>
            <div style="font-size:12px;color:#DFC9B8;margin-top:2px;">${ch.sub}</div>
          </button>
        `).join('')}
        <button class="choice-btn" id="btnBackBr">${pick('← 返回遠征星圖', '← Back to World Map')}</button>
      </div>
    </div>
  `;
  modal.classList.add('show');
  document.getElementById('btnBackBr').onclick = () => showCampaignMap();
  card.querySelectorAll('[data-ch]').forEach(el => {
    el.onclick = () => {
      const ch = brRaw.choices[Number(el.dataset.ch)];
      if (ch.action === 'elite_battle' && !getCurrentBoardState().computedUnits.some(u => !u.def.isRelicTile)) {
        sfx.playReject();
        showToast(pick('請至少部署 1 位可戰鬥神明再進入菁英試煉！', 'Deploy at least 1 combat unit before entering the Elite Trial!'));
        return;
      }
      if (ch.goldCost > 0 && state.gold < ch.goldCost) {
        sfx.playReject();
        showToast(pick(`神幣不足！此選項需要 ${ch.goldCost}G`, `Not enough Gold! Needs ${ch.goldCost}G.`));
        return;
      }
      if (ch.goldCost > 0) state.gold -= ch.goldCost;
      if (ch.corruptionDelta !== 0) {
        state.corruption = Math.max(0, Math.min(100, state.corruption + ch.corruptionDelta));
      }
      modal.classList.remove('show');
      if (ch.action === 'elite_battle' && brRaw.eliteWave) {
        startBattle(brRaw.eliteWave, () => grantSideBranchReward(brRaw, true), true);
      } else {
        sfx.playMerge();
        grantSideBranchReward(brRaw, false);
      }
    };
  });
}

// Kingdom-Rush Style Interactive Diorama World Map (1-Click Campaign Hub + Hover Intel!)
function showCampaignMap(selectedKey = null, bannerNote = '') {
  hideToast();
  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.add('wide');

  const activeKey = (typeof selectedKey === 'string' && selectedKey) ? selectedKey : `wave_${state.waveIndex}`;
  const prog = loadQuestProgress();

  const wavePins = [
    { key: 'wave_0', idx: 0, x: 20, y: 54, short: pick('Act I · 奧林匹斯', 'Act I · Olympus'), portrait: 'deep_one', lore: pick('希臘諸神廢墟，解封希臘神明與冥界裂隙。', 'Ruins of Olympus—Greek gods & Tartarus Rift.') },
    { key: 'wave_1', idx: 1, x: 48, y: 29, short: pick('Act II · 阿斯加德', 'Act II · Asgard'), portrait: 'jotunn', lore: pick('踏上崩毀彩虹橋，解封北歐神明（商店格1必出2★援軍！）與縛狼鎖裂隙。', 'Shattered Bifrost—unlocks Norse gods (guaranteed 2★ slot 1!) & Gleipnir Rift.') },
    { key: 'wave_2', idx: 2, x: 61, y: 71, short: pick('Act III · 杜阿特', 'Act III · Duat'), portrait: 'ammit', lore: pick('穿越埃及砂岩金字塔，解封九柱諸神、王名圈轉職刻印與杜阿特審判庭。', 'Duat Outpost—unlocks Egyptian gods, Cartouche engravings & Hall of Ma\'at.') },
    { key: 'wave_3', idx: 3, x: 81, y: 39, short: pick('終戰 · 沉沒拉萊耶', 'Boss · Sunken R\'lyeh'), portrait: 'cthulhu', lore: pick('直面你的造物主——拉萊耶沉睡者克蘇魯與雙深淵觸手！', 'Face your creator—Cthulhu, Dreamer of R\'lyeh, and twin abyssal tentacles!'), isBoss: true },
  ];

  const branchPins = [
    { key: 'br_greek_underworld', id: 'greek_underworld', x: 11, y: 76, short: pick('冥界裂隙', 'Tartarus Rift') },
    { key: 'br_norse_gleipnir',   id: 'norse_gleipnir',   x: 34, y: 41, short: pick('縛狼鎖裂隙', 'Gleipnir Rift') },
    { key: 'br_egypt_duat',       id: 'egypt_duat',       x: 75, y: 77, short: pick('杜阿特審判', 'Duat Trial') },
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
        ${cur ? `<div class="map-vessel-beacon">${pick('▼ 點此整軍出征', '▼ Click to Prep')}</div>` : ''}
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
      const wRaw = DATA.waves[idx];
      const w = locWave(wRaw);
      const wp = wavePins[idx];
      const isCur = idx === state.waveIndex;
      const status = idx < state.waveIndex ? pick('已攻破', 'Cleared') : isCur ? pick('當前主線目標（單擊節點直接進祭壇備戰）', 'Current Target (click to enter Altar)') : pick('尚未抵達', 'Upcoming');
      const enemyList = wRaw.enemies.map(e => `${locEnemyName(e)} (${e.hp} HP)`).join(pick('、', ', '));
      const tacticLine = getWaveTacticLine(wRaw, idx);
      return `
        <img src="${getPortraitUrl(wp.portrait)}" alt="${w.title}" />
        <div style="flex:1;min-width:0;">
          <div style="font-size:11px;font-weight:900;color:#FFD43B;">${w.act} · ${status}</div>
          <div style="font-size:16px;font-weight:900;color:#FFF;">${w.title} <span style="font-size:12px;color:#38D9A9;">${pick(`（獎金 +${w.rewardGold}G ＋ 神殿利息 ＋ 三選一戰利品）`, `(+${w.rewardGold}G + Interest + Spoils Choice)`)}</span></div>
          <div style="font-size:12px;color:#DFC9B8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${wp.lore} ｜ <b>${pick('敵陣：', 'Foes: ')}</b>${enemyList}</div>
          <div class="map-tactic-line"><span class="tactic-pill">${pick('戰術', 'TACTIC')}</span><span style="overflow:hidden;text-overflow:ellipsis;">${tacticLine}</span></div>
        </div>
        <button class="btn-chunky" id="btnMapAction" style="background:linear-gradient(180deg,#FFD43B,#E8590C);color:#140B0C;padding:10px 20px;font-size:14px;">${isCur ? pick('進祭壇整軍備戰 →', 'Enter Astral Altar →') : pick('返回星界祭壇', 'Back to Altar')}</button>
      `;
    }
    const brId = key.replace('br_', '');
    const brRaw = DATA.sideBranches.find(x => x.id === brId);
    const br = locBranch(brRaw);
    const unlocked = state.unlockedRealms.has(br.realm);
    const doneRun = state.completedBranchesThisRun.has(br.id);
    const step = prog[br.id] || 0;
    const chap = br.chapters[Math.min(2, step)];
    const btnLbl = !showRift ? pick('教學局 Wave 3 解鎖（跳過教學即開）', 'Unlocks Wave 3 in Run 1') : !unlocked ? pick('尚未踏足此神域', 'Realm Locked') : doneRun ? pick('本局已完成', 'Completed') : pick('直接闖入支線裂隙 →', 'Enter Side Rift →');
    return `
      <img src="${getPortraitUrl(br.portrait)}" alt="${br.name}" style="border-color:${br.color}" />
      <div style="flex:1;">
        <div style="font-size:11px;font-weight:900;color:${br.color};">${br.tag} · ${!showRift ? pick('Run 1 教學保護（Wave 3 解鎖／第 2 局起全開）', 'Run 1 onboarding lock (opens at Wave 3)') : pick(`跨局進度 ${step}/3 章`, `Meta Progress ${step}/3`)}</div>
        <div style="font-size:16px;font-weight:900;color:#FFF;">${br.name} — ${chap.title}</div>
        <div style="font-size:12px;color:#DFC9B8;margin-top:2px;">${pick(`勝利／完成必得遺物【${br.rewardRelic.name}】＋ 強力神明援軍，集滿 3/3 締結永久跨局秘契！`, `Guarantees Relic [${br.rewardRelic.name}] + Elite Ally; reach 3/3 for a permanent Meta Pact!`)}</div>
      </div>
      <button class="btn-chunky" id="btnMapEnterBranch" data-brid="${br.id}" style="background:${showRift && unlocked && !doneRun ? br.color : '#5C3A33'};color:${showRift && unlocked && !doneRun ? '#140B0C' : '#AAA'};padding:10px 20px;font-size:14px;">${btnLbl}</button>
    `;
  };

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <div>
        <h2 style="color:#FFD43B;margin:0;font-size:20px;">${pick('萬界收斂・逐域遠征星圖', 'World Convergence · Expedition Star Map')}</h2>
        <div style="font-size:11.5px;color:#DFC9B8;">${pick('滑鼠懸停預覽各島敵陣與掉落，<b>單擊發光節點立即出發</b>（主線進祭壇備戰／裂隙進支線試煉）！', 'Hover nodes to preview enemies & drops; <b>click a glowing node to deploy</b> (Main = Altar Prep, Rift = Side Trial)!')}</div>
      </div>
      <button class="btn-chunky" id="btnCloseMap" style="background:#5C3A33;padding:7px 18px;">${pick('進入星界祭壇 [ESC]', 'Enter Altar [ESC]')}</button>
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
        if (!state.unlockedRealms.has(br.realm)) { sfx.playReject(); showToast(pick('尚未踏足該神域！推進主線波次後解鎖。', 'Realm not unlocked yet! Advance main waves to unlock.')); return; }
        if (state.completedBranchesThisRun.has(br.id)) { sfx.playReject(); showToast(pick('本局已完成此支線裂隙！', 'Already cleared this Side Rift this run!')); return; }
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
          showToast(pick('支線裂隙將於教學局 Wave 3 解鎖（跳過教學或第 2 局起開局全開）！', 'Side Rifts unlock at Wave 3 in Run 1 (or right away if Tutorial is skipped)!'));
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
    ['gods', pick(`可招募神明與英雄 (${DATA.units.filter(u => !u.isRelicTile).length})`, `Gods & Heroes (${DATA.units.filter(u => !u.isRelicTile).length})`)],
    ['relics', pick(`全局遺物 (${DATA.spoils.filter(s => s.kind === 'global_relic').length + DATA.sideBranches.length})`, `Global Relics (${DATA.spoils.filter(s => s.kind === 'global_relic').length + DATA.sideBranches.length})`)],
    ['equips', pick(`單位裝備與刻印 (${DATA.spoils.filter(s => s.kind === 'engrave').length})`, `Unit Engravings (${DATA.spoils.filter(s => s.kind === 'engrave').length})`)],
    ['altar_tiles', pick(`祭壇神器格 (${DATA.units.filter(u => u.isRelicTile).length})`, `Altar Relic Tiles (${DATA.units.filter(u => u.isRelicTile).length})`)],
    ['fates', pick(`跨神系宿命彩蛋 (${DATA.fates.length})`, `Mythic Fates (${DATA.fates.length})`)],
    ['zodiacs', pick(`黃道十二宮 (${DATA.zodiacs.length})`, `Zodiacs (${DATA.zodiacs.length})`)],
  ];

  const explainMap = {
    gods: pick(
      '<b>【神明與英雄】</b>放進 5×5 星界祭壇作戰，按 [R] 旋轉空間導流方向；T1 凡人單標籤、T2–T5 主神雙標籤，3 隻相同自動三合一升星！',
      '<b>[Gods & Heroes]</b> Deploy on the 5×5 Altar and press [R] to rotate conduit arrows! Collect 3 identical copies to auto-merge up to ★★★.'
    ),
    relics: pick(
      '<b>【全局遺物】不佔祭壇格子、不佔人口上限！</b>類似《殺戮尖塔》遺物，獲得後常駐左側遺物欄，直接改寫全隊體質或金幣經濟規則。',
      '<b>[Global Relics]</b> Take zero altar tiles and zero deploy cap! Permanent passive buffs for your entire team or economy.'
    ),
    equips: pick(
      '<b>【單位裝備武器與格子刻印】不佔格子、不佔人口！</b>取得後會自動裝備給目前最強的出戰神明（售出該神明時自動退還，以便轉裝給其他主力，永不浪費！）。',
      '<b>[Unit Engravings]</b> Take zero tiles and zero cap! Newly claimed engravings auto-equip to your strongest deployed combat god (and automatically refund when sold so you can transfer them!).'
    ),
    altar_tiles: pick(
      '<b>【神器祭壇格（發電機建築）】直接佔 1 格 5×5 祭壇！</b>本身 0 攻擊力、不吃裝備刻印，但擁有超強四向導流箭頭且吃「鍛造」神職倍增，是連通四周主力的核心樞紐！',
      '<b>[Altar Relic Tiles]</b> Occupies 1 altar tile with 0 ATK, acting as a 4-way conduit engine (amplified by the Forge Domain!).'
    ),
    fates: pick(
      '<b>【跨神系宿命彩蛋】</b>將神話中有歷史淵源的跨陣營神明同時（或相鄰）擺上祭壇，立即解鎖隱藏金色強效被動！',
      '<b>[Mythic Fates]</b> Deploy iconic cross-pantheon pairings together (or adjacent) to trigger secret golden team passives!'
    ),
    zodiacs: pick(
      '<b>【黃道十二宮】</b>Wave 2 起於戰鬥中啟動，基礎每 <b>5.0 秒</b>依序輪轉一次（可被「奧術」神職與星象加速導流縮短至最短 2.0 秒），賦予全隊即時戰場祝福！',
      '<b>[Zodiac Wheel]</b> Activates in combat starting at <b>Wave 2</b>. Rotates every <b>5.0s base</b> (accelerated by Arcane & Zodiac Haste conduits, min 2.0s) to grant team-wide blessings!'
    ),
  };

  let bodyHtml = '';
  if (activeTab === 'gods' || activeTab === 'altar_tiles') {
    const list = DATA.units.filter(u => activeTab === 'altar_tiles' ? u.isRelicTile : !u.isRelicTile);
    bodyHtml = `<div class="codex-grid">${list.map(u => {
      const tm = TIER_META[u.tier || 1];
      const uName = locUnitName(u);
      const uPan = locUnitPantheon(u);
      const dStr = u.domains.map(id => {
        const dd = DATA.domains.find(x => x.id === id);
        return `<span class="syn-badge" style="background:${dd.color};font-size:10.5px;padding:1px 5px;">${locDomainName(dd)}</span>`;
      }).join(' ');
      return `
        <div class="codex-item" style="border-color:${tm.color}">
          <img src="${getPortraitUrl(u.id)}" alt="${uName}" />
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b style="color:#FFD43B;font-size:14px;">${uName}</b>
              <span style="font-size:11px;font-weight:900;color:${tm.color};">${locTierLabel(u.tier || 1, tm.label)} · ${u.cost}G</span>
            </div>
            <div style="font-size:10.5px;color:${PANTHEON_COLORS[u.pantheon]};font-weight:800;margin:2px 0;">${uPan} ${dStr}</div>
            <div style="font-size:11px;color:#38D9A9;line-height:1.35;">${locUnitAbility(u)}</div>
            <div style="font-size:10.5px;color:#DFC9B8;margin-top:3px;">${pick('導流：', 'Conduit: ')}${formatConduitDesc(u, 0)}</div>
          </div>
        </div>
      `;
    }).join('')}</div>`;
  } else if (activeTab === 'relics') {
    const list = [
      ...DATA.spoils.filter(s => s.kind === 'global_relic'),
      ...DATA.sideBranches.map(b => b.rewardRelic).filter(Boolean),
    ].map(locSpoil);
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
    const list = DATA.spoils.filter(s => s.kind === 'engrave').map(locSpoil);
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
  } else if (activeTab === 'zodiacs') {
    bodyHtml = `<div class="codex-grid">${DATA.zodiacs.map((zRaw, i) => {
      const z = locZodiac(zRaw);
      const col = zRaw.color || '#FFD43B';
      return `
        <div class="codex-item" style="border-color:${col};align-items:center;gap:12px;">
          <div class="item-ico-badge" style="border-color:${col};background:radial-gradient(circle, ${col}24, #1F1213);">${renderZodiacIconSvg(zRaw.id, col, 28)}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <b style="color:${col};font-size:15px;">${z.name}</b>
              <span class="syn-badge" style="background:${col};">#${i + 1}/6</span>
            </div>
            <div style="font-size:12px;color:#FFF5EA;font-weight:800;line-height:1.45;margin-top:4px;">${z.effect}</div>
            <div style="font-size:11px;color:#DFC9B8;margin-top:4px;">${pick('基礎輪轉 5.0s（奧術／星象加速可縮短）· Wave 2 起啟動', 'Base 5.0s cycle (Arcane/Zodiac Haste speeds up) · Wave 2+')}</div>
          </div>
        </div>
      `;
    }).join('')}</div>`;
  } else {
    bodyHtml = `<div class="codex-grid">${DATA.fates.map(fRaw => {
      const f = locFate(fRaw);
      const reqNames = fRaw.require.map(id => locUnitName(DATA.unitsById[id]) || id).join(' + ');
      return `
        <div class="codex-item" style="border-color:#F59F00;flex-direction:column;gap:5px;">
          <b style="color:#FFD43B;font-size:15px;">★ ${f.name}</b>
          <div style="font-size:11px;color:#38D9A9;font-weight:900;">${pick('配方：', 'Pair: ')}${reqNames}${fRaw.requireAdjacent ? pick('（須相鄰）', ' (Adjacent)') : pick('（同場即可）', ' (Any Tile)')}</div>
          <div style="font-size:12px;color:#FFF5EA;line-height:1.45;">${f.desc}</div>
        </div>
      `;
    }).join('')}</div>`;
  }

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <h2 style="color:#FFD43B;margin:0;">${pick('❖ 萬神圖鑑', '❖ Pantheon Codex')}</h2>
      <button class="btn-chunky" id="btnCloseCodex" style="background:#5C3A33;padding:7px 18px;">${t('closeEsc', {}, '關閉 [ESC]')}</button>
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
    return `<div class="conduit-report-pill muted">${pick('本戰未觸發空間導流（提示：按 [R] 旋轉箭頭對準隊友即可疊加增幅！）', 'No Spatial Conduits linked this battle (Tip: press [R] to aim arrows into allies!)')}</div>`;
  }
  const bits = [];
  if (report.bonusDmg > 0) {
    const pct = report.dmgSharePct > 0 ? pick(`（佔全隊輸出 ${report.dmgSharePct}%）`, ` (${report.dmgSharePct}% of team DMG)`) : '';
    bits.push(`${pick('額外增傷', 'Bonus DMG')} <b style="color:#FFD43B;">+${report.bonusDmg}</b>${pct}`);
  }
  if (report.bonusShield > 0) {
    const pct = report.shieldBoostPct > 0 ? pick(`（全隊坦度 +${report.shieldBoostPct}%）`, ` (+${report.shieldBoostPct}% team EHP)`) : '';
    bits.push(`${pick('導流護盾', 'Shield')} <b style="color:#74C0FC;">+${report.bonusShield}</b>${pct}`);
  }
  if (report.bonusHp > 0) {
    const pct = report.hpBoostPct > 0 ? pick(`（全隊血量 +${report.hpBoostPct}%）`, ` (+${report.hpBoostPct}% team HP)`) : '';
    bits.push(`${pick('導流生命', 'Bonus HP')} <b style="color:#51CF66;">+${report.bonusHp}</b>${pct}`);
  }
  if (bits.length === 0) {
    bits.push(pick(`已串聯 <b style="color:#38D9A9;">${report.buffedAlliesCount || 1} 名隊友</b>提供空間增益`, `Linked <b style="color:#38D9A9;">${report.buffedAlliesCount || 1} allies</b> with spatial buffs`));
  }
  const hubDetail = report.topHubSummary ? pick(`（${report.topHubSummary}）`, ` (${report.topHubSummary})`) : '';
  const hub = report.topHubName ? ` ｜ ${pick('最佳樞紐：', 'Top Hub: ')}<b style="color:#38D9A9;">${report.topHubName}</b>${hubDetail}` : '';
  const linkTag = report.linkCount > 0 ? pick(`（${report.linkCount} 條連線生效）`, ` (${report.linkCount} links)`) : '';
  return `<div class="conduit-report-pill">★ ${pick('空間導流', 'Spatial Conduits')}${linkTag}${pick('：', ': ')}${bits.join(' · ')}${hub}</div>`;
}

function showSpoilsChoiceModal(waveDef, goldSummaryText, conduitReport = null) {
  // Task 010A UX Fix #1: Never carry stale targeting banner into spoils/next wave!
  state.targeting = null;
  document.getElementById('targetingBanner')?.classList.remove('show');

  const modal = document.getElementById('modalOverlay');
  const card = document.getElementById('modalCard');
  card.classList.remove('wide');
  // Exclude already-owned unique global relics + unbiased Fisher-Yates shuffle!
  const ownedRelicIds = new Set(state.globalRelics.map(r => r.id));
  const candidates = DATA.spoils.filter(s => s.kind !== 'global_relic' || !ownedRelicIds.has(s.id));
  const pool = fisherYatesShuffle(candidates).slice(0, 3);
  const nextWave = locWave(DATA.waves[state.waveIndex] || DATA.waves[DATA.waves.length - 1]);

  const showLegend = isTutRunActive() && state.waveIndex <= 2;
  const spoilsLegendHtml = showLegend ? `
    <div class="spoils-legend">
      <span><b style="color:#FFD43B;">${pick('全局遺物', 'Global Relic')}</b>${pick('：常駐全隊被動、不佔格子', ': Permanent team passive, 0 tiles')}</span>
      <span><b style="color:#FF922B;">${pick('單位刻印', 'Engraving')}</b>${pick('：裝備給單一戰鬥神明，售出退還', ': Equip onto 1 god, refunded on sell')}</span>
      <span><b style="color:#38D9A9;">${pick('複製器', 'Duplicator')}</b>${pick('：複製場上任一神明 1★ 分身加速升星', ': Clones any unit into a 1★ copy')}</span>
    </div>` : '';

  card.innerHTML = `
    <div style="color:#40C057;font-weight:900;font-size:13px;">WAVE CLEARED · ${goldSummaryText}${pick('（祭壇升級費 -2G！）', ' (Altar Upgrade -2G!)')}</div>
    <h2 style="color:#FFD43B;margin:6px 0 4px;">${pick('戰利品三選一（遺物 / 可指派刻印 / 複製器）', 'Choose 1 of 3 Spoils (Relic / Engraving / Duplicator)')}</h2>
    <div style="font-size:12px;color:#DFC9B8;">${pick('下一站：', 'Next Wave: ')}<b>${nextWave.act} — ${nextWave.title}</b></div>
    ${conduitReport ? formatConduitSummaryHtml(conduitReport) : ''}
    ${spoilsLegendHtml}
    <div class="spoils-grid">
      ${pool.map((spRaw, i) => {
        const sp = locSpoil(spRaw);
        return `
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
          <div class="shop-buy-bar" style="background:${sp.color}">${pick('選擇此戰利品', 'Claim Spoil')}</div>
        </div>`;
      }).join('')}
    </div>
  `;
  modal.classList.add('show');
  card.querySelectorAll('[data-sp]').forEach(el => {
    el.onclick = () => {
      const sp = pool[Number(el.dataset.sp)];
      modal.classList.remove('show');
      const spMsg = applySpoil(sp);
      const mapBanner = rebuildRealmsForWave(state.waveIndex, true);
      const wasFrozen = state.shopFrozen;
      state.shopFrozen = false;
      if (!wasFrozen) rollShop(true);
      else renderAll();
      // Advance directly to World Map unless player needs to click a god to equip an Engraving first!
      if (sp.kind !== 'engrave' || state.engraveBag.length === 0) {
        const parts = [];
        if (spMsg && sp.kind === 'engrave') parts.push(spMsg);
        if (mapBanner) parts.push(mapBanner);
        if (isTutRunActive() && state.waveIndex >= 2 && !state.tutAnnounced.has('side_rift')) {
          state.tutAnnounced.add('side_rift');
          if (!mapBanner) {
            parts.push(pick('支線裂隙已解鎖：可單擊紫色／金色裂隙額外拿遺物與援軍！', 'Side Rifts Unlocked! Click purple/gold Rifts for bonus relics & elite allies!'));
          }
        }
        showCampaignMap(null, parts.join(' ｜ '));
      } else {
        onEnterWavePrep();
        if (mapBanner) showToast(pick(`${mapBanner}（點選上方「待裝刻印」裝到神明後按 [星圖]）`, `${mapBanner} (Click [Engravings] to equip before [Map]!)`), true);
      }
    };
  });
}

function applySpoil(sp) {
  sfx.playMerge();
  const lSp = locSpoil(sp);
  if (sp.kind === 'global_relic') {
    state.globalRelics.push(sp);
    if (sp.grantGold) state.gold += sp.grantGold;
    if (sp.healPlayer) { state.maxHp += sp.healPlayer; state.hp += sp.healPlayer; }
    if (sp.addCorruption) state.corruption = Math.min(100, state.corruption + sp.addCorruption);
    showToast(pick(`✦ 獲得全局遺物：【${lSp.name}】！`, `✦ Global Relic Acquired: [${lSp.name}]!`), true);
  } else if (sp.kind === 'engrave') {
    // Auto-equip onto best deployed combat god so gear is never forgotten in the bag!
    let targetSlot = null;
    let targetDef = null;
    let targetWhere = null;
    if (state.selectedCell) {
      const [sr, sc] = state.selectedCell;
      const s = state.grid[sr]?.[sc];
      const d = s ? DATA.unitsById[s.unitId] : null;
      if (s && d && !d.isRelicTile) { targetSlot = s; targetDef = d; targetWhere = { kind: 'grid', r: sr, c: sc }; }
    }
    if (!targetSlot) {
      let bestScore = -1;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const s = state.grid[r]?.[c];
          if (!s) continue;
          const d = DATA.unitsById[s.unitId];
          if (!d || d.isRelicTile) continue;
          const sc = (s.star || 1) * 100 + (d.atk || 0) - (s.engravings?.length || 0) * 10;
          if (sc > bestScore) { bestScore = sc; targetSlot = s; targetDef = d; targetWhere = { kind: 'grid', r, c }; }
        }
      }
    }
    if (!targetSlot) {
      for (let bi = 0; bi < state.bench.length; bi++) {
        const s = state.bench[bi];
        if (!s) continue;
        const d = DATA.unitsById[s.unitId];
        if (!d || d.isRelicTile) continue;
        targetSlot = s; targetDef = d; targetWhere = { kind: 'bench', bi };
        break;
      }
    }
    if (targetSlot && targetDef) {
      if (!targetSlot.engravings) targetSlot.engravings = [];
      targetSlot.engravings.push(sp);
      state.targeting = null;
      if (targetWhere.kind === 'grid') { state.selectedCell = [targetWhere.r, targetWhere.c]; state.selectedBench = null; }
      else { state.selectedBench = targetWhere.bi; state.selectedCell = null; }
      const msg = pick(`✦ 【${lSp.name}】已自動裝備給【${locUnitName(targetDef)}】！（出售單位可退還換人）`, `✦ [${lSp.name}] auto-equipped to [${locUnitName(targetDef)}]! (Sell unit to refund & move)`);
      showToast(msg, true);
      return msg;
    } else {
      state.engraveBag.push(sp);
      state.targeting = { type: 'engrave', bagIndex: state.engraveBag.length - 1 };
      showToast(pick(`✦ 獲得【${lSp.name}】！請點選祭壇或備戰席的戰鬥神明裝備（ESC 暫存背包）`, `✦ Got [${lSp.name}]! Click any combat god to equip (ESC to store in bag).`), true);
    }
  } else if (sp.kind === 'consumable') {
    if (sp.grantDuplicators) state.duplicators += sp.grantDuplicators;
    if (sp.grantGold) state.gold += sp.grantGold;
    showToast(pick(`★ 獲得【星界複製器 ×${sp.grantDuplicators || 1}】！點擊上方【複製 ×${state.duplicators}】即可使用`, `★ Got [Astral Duplicator ×${sp.grantDuplicators || 1}]! Click [Clone ×${state.duplicators}] at the top bar to use.`), true);
  }
}

// ============================================================================
// REAL-TIME BATTLE + REACTIVE BOSS BANTER + THROTTLED HUD
// ============================================================================
function buildReactiveBanter(waveDefRaw, boardState) {
  const waveDef = locWave(waveDefRaw);
  if (!waveDefRaw.isBoss) {
    if (state.corruption >= 70) {
      return pick(
        `深淵低語迴盪：「侵蝕已達 ${state.corruption}%……連你的神明都在渴求鮮血與瘋狂！」`,
        `Abyssal Whisper: "Corruption at ${state.corruption}%... even your gods hunger for madness!"`
      );
    }
    return waveDef.banter || `${waveDef.act} — ${waveDef.title}`;
  }
  const ids = new Set(boardState.computedUnits.map(u => u.def.id));
  if (state.corruption >= 70) {
    return pick(
      '克蘇魯低語：「聽見你血管裡的潮聲了嗎？你以為在反抗我，其實正一步步成為新的拉萊耶！」',
      'Cthulhu whispers: "Hear the tide in your veins? You think you defy me—you are becoming the new R\'lyeh!"'
    );
  }
  const named = [];
  if (ids.has('herald_vessel')) named.push(pick('我親手捏出的空殼', 'my own cast-off husk'));
  if (ids.has('zeus')) named.push(pick('宙斯的雷電', 'Zeus\'s lightning'));
  if (ids.has('odin') || ids.has('thor')) named.push(pick('阿斯加德的雷與長槍', 'Asgard\'s storm and spear'));
  if (ids.has('ra') || ids.has('anubis')) named.push(pick('杜阿特的烈日與天平', 'Duat\'s sun and scales'));
  if (ids.has('hades')) named.push(pick('冥王的死氣', 'Hades\'s death'));
  if (named.length > 0) {
    return pick(
      `克蘇魯低語：「${named.join('、')}？在拉萊耶的夢裡，你們全都是待吞的餘燼——回到深淵吧，叛徒！」`,
      `Cthulhu whispers: "${named.join(', ')}? Mere embers inside R'lyeh's dream—return to the deep, traitor!"`
    );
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
    const av = locAvatar(AVATARS.find(a => a.id === state.avatarId) || AVATARS[0]);
    if (battleTutState?.active) {
      battleTutState.used = true;
      battleTutState.hitHideAt = eng.time + 2.6;
      setBattleTutPill(pick(`★ 星使干預命中！【${av.snapName}】爆發生效！`, `★ HERALD SNAP HIT! [${av.snapName}] unleashed!`), 'hit');
    }
  }
}

function startBattle(customWave = null, onCustomWin = null, isSideBranch = false, skipPreStory = false) {
  if (state.battleEngine || state.battleFinishTimer) return; // Strict re-entry guard!
  if (!customWave && isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy') return;
  const boardState = getCurrentBoardState();
  if (!boardState.computedUnits.some(u => !u.def.isRelicTile)) {
    sfx.playReject();
    showToast(pick('請至少部署 1 位可戰鬥神明再開戰！', 'Deploy at least 1 combat god before starting battle!'));
    return;
  }

  if (!skipPreStory && !isSideBranch && !customWave) {
    const preKey = `w${state.waveIndex + 1}_pre`;
    if (STORY_BEATS[preKey]) {
      const seen = loadSeenStories();
      if (!seen.skipAll && !seen.keys.includes(preKey)) {
        showStoryBeatModal(preKey, () => startBattle(customWave, onCustomWin, isSideBranch, true), {
          ctaZh: '迎戰！',
          ctaEn: 'To Battle!',
        });
        return;
      }
    }
  }

  // Task 010A UX Fix #1: Clear targeting mode AND immediately strip targeting banner/glow before battle!
  if (state.targeting) {
    state.targeting = null;
    document.getElementById('targetingBanner')?.classList.remove('show');
    renderAll();
  }
  const isTutorialWave1 = isTutRunActive() && state.waveIndex === 0 && !isSideBranch;
  if (isTutorialWave1) {
    state.tutStep = 'wave1_done';
    // Spec C: Tutorial Wave 1 defaults strictly to 1x speed (no auto speedup)
    state.battleSpeed = 1;
    document.getElementById('btnSpeed').textContent = t('speedBtn', { spd: 1 }, '倍速：1x [X]');
  }
  battleTutState = isTutorialWave1
    ? { active: true, prompted: false, reminded: false, readyAt: -1, used: false, hitHideAt: -1 }
    : null;
  setBattleTutPill('');

  document.getElementById('tutGuideBar').classList.remove('show');
  document.getElementById('sandboxBar').classList.remove('show');
  const rawWave = customWave || DATA.waves[state.waveIndex];
  const effEclipseLevel = (!customWave && !isSideBranch) ? (state.eclipseLevel || 0) : 0;
  const waveDef = (effEclipseLevel >= 1 && typeof applyEclipseWaveModifier === 'function')
    ? applyEclipseWaveModifier(rawWave, effEclipseLevel)
    : rawWave;
  const banterLine = buildReactiveBanter(waveDef, boardState);
  const hideZodiac = (state.waveIndex === 0 && !isSideBranch);
  const engine = new BattleEngine({
    boardState,
    waveDef,
    zodiacsDef: DATA.zodiacs,
    corruption: state.corruption,
    avatarId: state.avatarId,
    banterOverride: banterLine,
    tutorialSnapBoost: isTutorialWave1,
    zodiacEnabled: !hideZodiac,
    eclipseLevel: effEclipseLevel,
  });

  state.battleEngine = engine;
  state.battleHideZodiac = hideZodiac;
  state.lastHudSnapshot = { zodiac: -2, logLen: -1, dpsKey: '' };
  renderer.reset();
  renderer.primeCoords(engine);

  document.getElementById('battleOverlay').classList.add('show');
  const lWaveTop = locWave(waveDef);
  document.getElementById('bossBanterBar').textContent = (!waveDef.isBoss && skipPreStory)
    ? pick(`${lWaveTop.act} · ${lWaveTop.title}`, `${lWaveTop.act} — Clear ${lWaveTop.title}`)
    : banterLine;
  sfx.setBgmMode?.(waveDef.isBoss ? 'boss' : 'battle');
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

  const zRibbon = document.getElementById('zodiacRibbon');
  if (zRibbon) {
    if (state.battleHideZodiac) {
      zRibbon.style.display = 'none';
    } else {
      zRibbon.style.display = 'flex';
      if (force || snap.zodiac !== engine.zodiacIndex) {
        snap.zodiac = engine.zodiacIndex;
        zRibbon.innerHTML = DATA.zodiacs.map((zRaw, i) => {
          const z = locZodiac(zRaw);
          return `
          <div class="zodiac-item ${i === engine.zodiacIndex ? 'active' : ''}">
            ${z.name}${i === engine.zodiacIndex ? ` · ${z.effect}` : ''}
          </div>`;
        }).join('');
      }
    }
  }

  const totalDmg = Math.max(1, engine.allies.reduce((s, a) => s + a.damageDealt, 0));
  const sorted = [...engine.allies].filter(a => !a.def.isRelicTile).sort((a, b) => b.damageDealt - a.damageDealt).slice(0, 5);
  const cRep = engine.getConduitReport();
  const dpsKey = `${sorted.map(a => `${a.uid}:${a.damageDealt}`).join('|')}|C:${cRep.bonusDmg}:${cRep.bonusShield}:${cRep.bonusHp}`;
  if (force || snap.dpsKey !== dpsKey) {
    snap.dpsKey = dpsKey;
    const liveBits = [];
    if (cRep.bonusDmg > 0) liveBits.push(`${pick('增傷', 'DMG')} <b style="color:#FFD43B;">+${cRep.bonusDmg}</b>${cRep.dmgSharePct > 0 ? ` (+${cRep.dmgSharePct}%)` : ''}`);
    if (cRep.bonusShield > 0) liveBits.push(`${pick('護盾', 'SHD')} <b style="color:#74C0FC;">+${cRep.bonusShield}</b>${cRep.shieldBoostPct > 0 ? ` (+${cRep.shieldBoostPct}%)` : ''}`);
    if (cRep.bonusHp > 0) liveBits.push(`${pick('生命', 'HP')} <b style="color:#51CF66;">+${cRep.bonusHp}</b>${cRep.hpBoostPct > 0 ? ` (+${cRep.hpBoostPct}%)` : ''}`);
    const liveSummary = cRep.linkCount === 0 && liveBits.length === 0
      ? `<div style="color:#A68F85;">${pick('尚未連線（整軍按 [R] 旋轉）', 'No links yet (Press [R] in prep)')}</div>`
      : `<div style="color:#FFF5EA;">${liveBits.length > 0 ? liveBits.join(' · ') : pick(`已串聯 ${cRep.buffedAlliesCount || 1} 員提供空間增益`, `Buffing ${cRep.buffedAlliesCount || 1} linked allies`)}</div>`;
    const conduitLiveHtml = `
      <div style="margin-top:4px;padding:6px 8px;background:#241515;border:2px solid #5C3A33;border-radius:8px;font-size:11px;line-height:1.45;">
        <div style="color:#FFD43B;font-weight:900;">★ ${pick(`空間導流（${cRep.linkCount} 條連線）`, `Conduits (${cRep.linkCount} links)`)}</div>
        ${liveSummary}
        ${cRep.topHubName ? `<div style="color:#38D9A9;font-size:11px;">${pick('最佳樞紐：', 'Top Hub: ')}${cRep.topHubName}</div>` : ''}
      </div>
    `;
    document.getElementById('dpsList').innerHTML = sorted.map(a => {
      const pct = Math.round((a.damageDealt / totalDmg) * 100);
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;">
            <span>${locUnitName(a.def)}</span><span style="color:#FFD43B">${a.damageDealt} (${pct}%)</span>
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
  const av = locAvatar(AVATARS.find(a => a.id === state.avatarId) || AVATARS[0]);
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
        setBattleTutPill(pick('★ 充能完畢！按 [SPACE] 施放星使干預！', '★ CHARGED! Press [SPACE] to cast Herald Snap!'));
      } else if (!battleTutState.reminded && engine.time - battleTutState.readyAt >= 6.0) {
        battleTutState.reminded = true;
        setBattleTutPill(pick('提醒：按鍵盤 [SPACE] 或點下方發光按鈕，立刻釋放星使干預！', 'Reminder: Press [SPACE] or click the glowing button below!'));
      }
    } else if (battleTutState.used && battleTutState.hitHideAt > 0 && engine.time >= battleTutState.hitHideAt) {
      battleTutState.hitHideAt = -1;
      setBattleTutPill('');
    }
  }

  if (engine.snapReady) {
    snapBtn.className = `snap-btn ready ${tutSnapPromptActive ? 'tut-highlight' : ''}`;
    snapLabel.textContent = engine.bossTelegraphTimer > 0
      ? t('snapReadyBoss', {}, '★ 立刻按 [SPACE] 打斷克蘇魯大招！')
      : t('snapReady', { name: av.snapName }, `★ 星使干預：【${av.snapName}】 [SPACE · 就緒!]`);
  } else {
    snapBtn.className = 'snap-btn';
    snapLabel.textContent = t('snapCharging', { name: av.snapName, pct: Math.floor(engine.snapEnergy) }, `星使干預：【${av.snapName}】 [SPACE] (${Math.floor(engine.snapEnergy)}%)`);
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
    const goldBreakdown = pick(
      `+${totalGold}G (獎金${waveDef.rewardGold}${interest ? `+息${interest}` : ''}${streakGold ? `+連勝${streakGold}` : ''}${relicGold ? `+遺物${relicGold}` : ''})`,
      `+${totalGold}G (Base ${waveDef.rewardGold}${interest ? `+Int ${interest}` : ''}${streakGold ? `+Streak ${streakGold}` : ''}${relicGold ? `+Relic ${relicGold}` : ''})`
    );

    const isFinal = state.waveIndex >= DATA.waves.length - 1;
    if (isFinal) {
      state.runStarted = false;
      clearActiveRunSave();
      const tutJustFinished = isTutRunActive();
      if (tutJustFinished) markTutorialCompleted(false);
      const mvp = [...engine.allies].filter(a => !a.def.isRelicTile).sort((a, b) => b.damageDealt - a.damageDealt)[0];
      const endingKey = state.corruption >= 70 ? 'madness' : (state.corruption <= 30 ? 'clarity' : 'arbiter');
      recordRunVictoryMeta(endingKey);
      const ending = state.corruption >= 70
        ? {
            tag: pick('深淵狂化結局', 'ABYSSAL MADNESS ENDING'),
            color: '#20C997',
            text: pick(
              '克蘇魯倒下了——而深海的觸鬚正從你的祭壇重新生長。你殺死了舊主，卻成了諸神下一個恐懼的夢魘。',
              'Cthulhu falls—yet abyssal tentacles sprout anew from your altar. You slew your old master, only to become the pantheon\'s next nightmare.'
            ),
          }
        : state.corruption <= 30
        ? {
            tag: pick('清明神性結局', 'DIVINE CLARITY ENDING'),
            color: '#FFD43B',
            text: pick(
              '拉萊耶沉入死寂。你熄滅了體內最後一絲深淵餘燼——但星海彼端，盲目痴愚之源阿撒托斯的笛聲仍未停止（Act IV・待啟）。',
              'R\'lyeh sinks into silence. You extinguish the last ember of the abyss within—yet far across the stars, Azathoth\'s flutes still play (Act IV awaits).'
            ),
          }
        : {
            tag: pick('裂界裁決結局', 'RIFT ARBITER ENDING'),
            color: '#9775FA',
            text: pick(
              '眾神的神力在你胸口達成危險的平衡。你不屬於奧林匹斯，也不再屬於深淵——你是萬界收斂唯一的裁決者。',
              'Divine fire and abyssal ink lock in fragile balance within your chest. Neither Olympian nor Old One—you stand as the sole Arbiter of Convergence.'
            ),
          };

      const eclVictoryBadge = (state.eclipseLevel || 0) >= 1 ? `<span class="eclipse-hud-badge" style="font-size:11px;padding:1px 7px;vertical-align:baseline;">E+1</span>` : '';
      card.innerHTML = `
        <div style="text-align:center;">
          <div style="font-size:12px;font-weight:900;color:${ending.color};letter-spacing:2px;">${eclVictoryBadge}${ending.tag} · VICTORY</div>
          <h1 style="color:#FFD43B;margin:6px 0;">${pick('逆弒成功：拉萊耶已沉默！', 'VICTORY: R\'LYEH FALLS SILENT!')}</h1>
          <p style="color:#FFF5EA;font-size:13.5px;line-height:1.65;max-width:640px;margin:0 auto 14px;">${ending.text}</p>
          ${tutJustFinished ? `<div style="color:#38D9A9;font-weight:900;font-size:13px;margin-bottom:10px;">${pick('★ 全部系統已解鎖，下一局自由構築！', '★ All systems unlocked—full freedom on your next run!')}</div>` : ''}
          <div class="stat-strip" style="margin-bottom:10px;">
            <span style="color:#FFD43B">MVP: ${mvp ? `${locUnitName(mvp.def)} (${mvp.damageDealt})` : '-'}</span>
            <span style="color:#FF8787">${pick('最高單擊：', 'Max Hit: ')}${engine.maxSingleHit}</span>
            <span style="color:#38D9A9">${pick('最終侵蝕：', 'Corruption: ')}${state.corruption}%</span>
            <span style="color:#74C0FC">${pick('祭壇', 'Altar')} Lv.${state.altarLevel}</span>
          </div>
          ${formatConduitSummaryHtml(engine.getConduitReport())}
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button class="btn-chunky" id="btnQuickRetry" style="background:linear-gradient(180deg,#FFD43B,#E8590C);color:#140B0C;padding:12px 24px;font-size:15.5px;">${pick('⚡ 立刻再戰（同化身）', '⚡ Quick Retry (Same Vessel)')}</button>
            <button class="btn-chunky" id="btnOk" style="background:#5C3A33;color:#FFF5EA;padding:11px 20px;font-size:14px;">${pick('換新化身開局', 'Choose New Vessel')}</button>
            <button class="btn-chunky" id="btnCopyOneLiner" style="background:#3B251D;border-color:#FFD43B;color:#FFD43B;padding:10px 16px;font-size:13.5px;">${pick('複製單行戰報', 'Copy 1-Line Report')}</button>
            <button class="btn-chunky" id="btnCopyRunData" style="background:#3B251D;border-color:#38D9A9;color:#38D9A9;padding:10px 16px;font-size:13.5px;">${pick('複製數據 (JSON)', 'Copy JSON')}</button>
            ${getFeedbackFormUrl() ? `<button class="btn-chunky" id="btnResultFeedback" style="background:#2B8A3E;padding:10px 18px;font-size:13.5px;">${pick('✎ 提供意見', '✎ Give Feedback')}</button>` : ''}
          </div>
        </div>
      `;
      modal.classList.add('show');
      document.getElementById('btnQuickRetry').onclick = () => { modal.classList.remove('show'); initNewRun(state.avatarId, { eclipseLevel: state.eclipseLevel || 0 }); };
      document.getElementById('btnOk').onclick = () => { modal.classList.remove('show'); showStoryPrologue(); };
      const oneLineBtn = document.getElementById('btnCopyOneLiner');
      if (oneLineBtn) oneLineBtn.onclick = () => copyRunOneLiner('victory', oneLineBtn);
      const copyBtn = document.getElementById('btnCopyRunData');
      if (copyBtn) copyBtn.onclick = () => copyRunExportJson('victory', copyBtn);
      const fbBtn = document.getElementById('btnResultFeedback');
      if (fbBtn) fbBtn.onclick = openFeedbackForm;
    } else {
      const clearedWaveNum = waveDef.wave || (state.waveIndex + 1);
      state.waveIndex++;
      const conduitRep = engine.getConduitReport();
      showStoryBeatModal(`w${clearedWaveNum}_post`, () => {
        showSpoilsChoiceModal(waveDef, goldBreakdown, conduitRep);
      }, { ctaZh: '領取戰利品', ctaEn: 'Claim Spoils' });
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
        consolationNote = pick('（獲得 4G 整軍慰問金與 1 次免費刷新）', '(+4G recovery gold & 1 free shop roll!)');
        rollShop(true);
      } else {
        consolationNote = pick('（獲得 4G 整軍慰問金，並已保留凍結商店）', '(+4G recovery gold; frozen shop preserved!)');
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
    const lWave = locWave(waveDef);
    const taunt = waveDef.isBoss
      ? pick(
          '克蘇魯冷笑：「殘次品終究會回到深海的夢裡。但普羅米修斯的火星……為何還不熄滅？」',
          'Cthulhu scoffs: "Defective husks return to the deep dream. Yet Prometheus\'s ember... why won\'t it die?"'
        )
      : pick(
          `${lWave.title} 擊潰了你的陣線——別灰心，整軍後立刻再戰！`,
          `${lWave.title} broke your formation—regroup and strike back!`
        );
    const coachTip = buildDefeatCoachingTip(getCurrentBoardState());

    const eclDefeatBadge = (state.eclipseLevel || 0) >= 1 ? `<span class="eclipse-hud-badge" style="font-size:11px;padding:1px 7px;vertical-align:middle;">E+1</span>` : '';
    card.innerHTML = `
      <div style="text-align:center;">
        <h2 style="color:#FF8787;margin:8px 0;">${eclDefeatBadge}${dead ? pick('星使容器碎裂', 'Herald Vessel Shattered') : pick('陣線潰敗 (-15 生命)', 'Formation Broken (-15 HP)')}</h2>
        <p style="color:#FFF5EA;font-size:13.5px;line-height:1.6;">${taunt}</p>
        <div style="background:#221415;border:2px solid #FFD43B;border-radius:10px;padding:8px 12px;margin:8px auto;max-width:640px;color:#FFD43B;font-size:12.5px;font-weight:800;">★ ${coachTip}</div>
        ${formatConduitSummaryHtml(engine.getConduitReport())}
        ${tutJustFinished ? `<p style="color:#38D9A9;font-weight:900;font-size:13px;">${pick('★ 全部系統已解鎖，下一局自由構築！', '★ All systems unlocked—full freedom on your next run!')}</p>` : ''}
        <p style="color:#DFC9B8;font-size:12px;">${consolationNote} ${pick('你的跨局支線進度皆已永久保留。', 'All cross-run Side Rift progress is saved.')}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
          ${dead ? `<button class="btn-chunky" id="btnQuickRetry" style="background:linear-gradient(180deg,#FFD43B,#E8590C);color:#140B0C;padding:10px 24px;font-size:15px;">${pick('⚡ 立刻再戰（同化身）', '⚡ Quick Retry (Same Vessel)')}</button>` : ''}
          <button class="btn-chunky" id="btnOk" style="background:${dead ? '#5C3A33' : '#E03131'};padding:10px ${dead ? 20 : 28}px;font-size:${dead ? 14 : 15.5}px;">${dead ? pick('換新化身開局', 'Choose New Vessel') : pick('返回祭壇整軍', 'Return to Altar')}</button>
          <button class="btn-chunky" id="btnCopyOneLiner" style="background:#3B251D;border-color:#FFD43B;color:#FFD43B;padding:9px 15px;font-size:13px;">${pick('複製單行戰報', 'Copy 1-Line Report')}</button>
          <button class="btn-chunky" id="btnCopyRunData" style="background:#3B251D;border-color:#38D9A9;color:#38D9A9;padding:9px 15px;font-size:13px;">${pick('複製數據 (JSON)', 'Copy JSON')}</button>
          ${getFeedbackFormUrl() ? `<button class="btn-chunky" id="btnResultFeedback" style="background:#2B8A3E;padding:9px 16px;font-size:13px;">${pick('✎ 提供意見', '✎ Give Feedback')}</button>` : ''}
        </div>
      </div>
    `;
    modal.classList.add('show');
    const qrBtn = document.getElementById('btnQuickRetry');
    if (qrBtn) qrBtn.onclick = () => { modal.classList.remove('show'); initNewRun(state.avatarId, { eclipseLevel: state.eclipseLevel || 0 }); };
    document.getElementById('btnOk').onclick = () => {
      modal.classList.remove('show');
      if (dead) showStoryPrologue();
    };
    const oneLineBtn = document.getElementById('btnCopyOneLiner');
    if (oneLineBtn) oneLineBtn.onclick = () => copyRunOneLiner(dead ? 'defeat_run' : 'defeat_wave', oneLineBtn);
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
    showTooltip(`<div style="color:#FFD43B;font-weight:900;">${pick(`神幣（${state.gold}G）`, `Gold (${state.gold}G)`)}</div><div style="margin-top:3px;">${pick('用於在下方商店招募神明、刷新商店或升級星界祭壇。', 'Spend Gold to recruit gods, roll the shop, or upgrade your Astral Altar.')}</div>`, e);
    return;
  }
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">${pick('神殿利息機制', 'Temple Interest')}</div><div style="margin-top:3px;">${pick(`主線勝場時，每持有 10G 額外領 <b>+2G 利息</b>（上限 +6G，存滿 30G 吃滿！）。<br/>目前預估下場利息：<b>+${getInterestPreview()}G</b>`, `On main wave wins, earn <b>+2G interest</b> per 10G saved (max +6G at 30G).<br/>Next wave interest: <b>+${getInterestPreview()}G</b>`)}</div>`, e);
});
document.getElementById('goldBadge').addEventListener('mouseleave', hideTooltip);

const nextEnemyPreviewEl = document.getElementById('nextEnemyPreview');
if (nextEnemyPreviewEl) {
  const WAVE_TIPS_ZH = [
    '提示：將 [R] 導流箭頭指向前排坦／輸出，能量滿按 [SPACE] 爆破敵陣！',
    '提示：霜巨攻擊力大增！建議升級祭壇、湊 ★★ 或把坦克站上【壁壘格】吸收傷害。',
    '提示：阿米特血量低於 50% 會回血狂暴！善用【劇毒】減療（梅杜莎）或高爆發帶走。',
    '提示：留好 [SPACE]！克蘇魯蓄力【夢境坍縮】紅條（2.2s）時按下即可打斷並暈眩！',
  ];
  const WAVE_TIPS_EN = [
    'Tip: Aim [R] conduit arrows at your frontline/carry, and press [SPACE] when charged!',
    'Tip: Frost Giants hit hard! Upgrade your Altar, merge ★★, or place a tank on the Bastion tile.',
    'Tip: Ammit heals & enrages below 50% HP! Bring Poison (Medusa) to cut healing or burst DPS.',
    'Tip: Save [SPACE]! Press it during Cthulhu\'s red 2.2s [Dream Collapse] cast to interrupt & stun!',
  ];
  nextEnemyPreviewEl.addEventListener('mousemove', (e) => {
    const rawW = DATA.waves[Math.min(DATA.waves.length - 1, state.waveIndex)];
    if (!rawW) return;
    const lw = locWave(rawW);
    const tacticLine = getWaveTacticLine(rawW, Math.min(DATA.waves.length - 1, state.waveIndex));
    const rows = (rawW.enemies || []).map(en => {
      const eName = locEnemyName(en);
      const role = getEnemyRoleMeta(en);
      const targetTxt = pick(en.targetZh || '', en.targetEn || '');
      const pillLabel = targetTxt ? `${role.label} · ${targetTxt}` : role.label;
      return `<div class="enemy-tip-row">
        <img src="${getPortraitUrl(en.sprite)}" style="width:26px;height:26px;border-radius:5px;object-fit:cover;border:1.5px solid #140B0C;flex-shrink:0;" />
        <span class="enemy-tip-name">${eName}</span>
        <span class="enemy-role-pill ${role.cls}">${pillLabel}</span>
        <span style="color:#FFD43B;font-size:10.5px;font-weight:900;flex-shrink:0;">⚔${en.atk}</span>
        <span style="color:#FF8787;font-size:10.5px;font-weight:900;flex-shrink:0;">♥${en.hp}</span>
      </div>`;
    }).join('');
    const hasReinf = Array.isArray(rawW.reinforcements) && rawW.reinforcements.length > 0;
    const tip = pick(WAVE_TIPS_ZH[state.waveIndex] || WAVE_TIPS_ZH[0], WAVE_TIPS_EN[state.waveIndex] || WAVE_TIPS_EN[0]);
    showTooltip(
      `<div style="color:#FFA8A8;font-weight:900;font-size:12.5px;">${pick('下戰敵軍情報', 'Upcoming Enemies')} · ${lw.title}</div>
       <div class="enemy-tip-tactic">${tacticLine}</div>
       ${rows}
       ${hasReinf ? `<div style="margin-top:4px;color:#FFD8A8;font-size:10.5px;font-weight:800;">+ ${pick('戰鬥中盤將有 1 波增援登陸', '1 reinforcement wave arrives mid-battle')}</div>` : ''}
       <div style="margin-top:6px;padding-top:5px;border-top:1px solid #4A322C;color:#38D9A9;font-size:11px;font-weight:800;">${tip}</div>`,
      e
    );
  });
  nextEnemyPreviewEl.addEventListener('mouseleave', hideTooltip);
}

const corrTooltipHtml = () => {
  if (!tutAllows('corr')) {
    return `<div style="color:#ADB5BD;font-weight:900;">${pick('深淵之血沉睡中', 'Abyssal Blood Dormant')}</div><div style="margin-top:4px;">${pick('通過 Wave 1 抵達 Wave 2 後解鎖「深淵侵蝕調律」，可主動切換清明護盾流或高風險狂化流！', 'Clear Wave 1 to unlock Corruption Tuning—choose between Clarity Shields or high-risk Madness!')}</div>`;
  }
  const cur = state.corruption >= 70 ? pick('目前：【狂化】', 'State: [Madness]') : state.corruption > 30 ? pick('目前：【共鳴】', 'State: [Resonance]') : pick('目前：【清明】', 'State: [Clarity]');
  return `<div style="color:#38D9A9;font-weight:900;">${pick(`深淵侵蝕調律條（${cur} ${state.corruption}%）`, `Abyssal Corruption (${cur} ${state.corruption}%)`)}</div>
    <div style="margin-top:4px;">${pick(
      '• <b>0–30% 清明</b>：暴擊 +10%、護盾 +12%（穩健流）<br/>• <b>31–69% 共鳴</b>：全隊攻擊 +12%（均衡期）<br/>• <b>70–100% 狂化</b>：攻 +26%、速 +32%，但受傷害 +25%、盾療 -35%、每秒扣 3% 血！',
      '• <b>0–30% Clarity</b>: +10% Crit, +12% Shield (Safe)<br/>• <b>31–69% Resonance</b>: +12% Team ATK (Balanced)<br/>• <b>70–100% Madness</b>: +26% ATK, +32% SPD, but +25% DMG taken, -35% Heal/Shield, -3% HP/s!'
    )}</div>
    <div style="margin-top:4px;color:#FFD43B;">${pick('點左側 <b>[淨化-]</b> 或右側 <b>[+獻祭]</b> 每次花費 <b>3G</b> 調整 ±15%。', 'Click <b>[Purify-]</b> or <b>[+Sacrifice]</b> for <b>3G</b> to shift ±15%.')}</div>`;
};
document.getElementById('corrBadge').addEventListener('mousemove', (e) => showTooltip(corrTooltipHtml(), e));
document.getElementById('corrBadge').addEventListener('mouseleave', hideTooltip);
document.getElementById('btnCorrDown').addEventListener('mousemove', (e) => showTooltip(
  `<div style="color:#51CF66;font-weight:900;">${pick('聖泉淨化（3G → 侵蝕 -15%）', 'Purify (3G → -15% Corruption)')}</div><div style="margin-top:3px;">${pick('壓低侵蝕至 <b>30% 以下</b>維持【清明】暴擊與聖盾加成，或解除狂化流血。', 'Lower Corruption under <b>30%</b> for Clarity Crit & Shield bonuses.')}</div>`, e
));
document.getElementById('btnCorrDown').addEventListener('mouseleave', hideTooltip);
document.getElementById('btnCorrUp').addEventListener('mousemove', (e) => showTooltip(
  `<div style="color:#B197FC;font-weight:900;">${pick('深淵獻祭（3G → 侵蝕 +15%）', 'Sacrifice (3G → +15% Corruption)')}</div><div style="margin-top:3px;">${pick('主動推升侵蝕衝破 <b>70%【狂化】</b>觸發高攻高攻速玻璃大砲，並放大混沌神職與星使增幅！', 'Push past <b>70% Madness</b> for huge ATK/SPD glass-cannon scaling!')}</div>`, e
));
document.getElementById('btnCorrUp').addEventListener('mouseleave', hideTooltip);

document.getElementById('avatarTag').addEventListener('mousemove', (e) => {
  const av = locAvatar(AVATARS.find(a => a.id === state.avatarId) || AVATARS[0]);
  showTooltip(`<div style="color:${av.color};font-weight:900;">${av.name} · ${av.title}</div><div style="margin-top:4px;"><b>[SPACE] ${av.snapName}</b>: ${av.snapDesc}</div>`, e);
});
document.getElementById('avatarTag').addEventListener('mouseleave', hideTooltip);

document.getElementById('btnUpgradeAltar').onclick = upgradeAltar;
document.getElementById('btnUpgradeAltar').addEventListener('mousemove', (e) => {
  if (state.altarLevel >= 5) return;
  const nxt = getAltarConfig(state.altarLevel + 1);
  const oddsStr = nxt.tierOdds.map((p, i) => p > 0 ? `T${i + 1}:${Math.round(p * 100)}%` : null).filter(Boolean).join(' / ');
  const nxtLbl = locAltarLabel(nxt.level, nxt.label);
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">${pick(`升級至祭壇 Lv.${nxt.level} (${getUpgradeCost()}G)`, `Upgrade Altar to Lv.${nxt.level} (${getUpgradeCost()}G)`)}</div><div style="margin-top:4px;">${pick(`• 部署上限提升至 <b>${nxt.deployCap} 隻</b><br/>• 開放祭壇空間：<b>${nxtLbl}</b><br/>• 嚴格分桶神階機率：<b>${oddsStr}</b><br/>• 每贏一場主線升級費自動 -2G`, `• Deploy Cap: <b>${nxt.deployCap} units</b><br/>• Unlocked Grid: <b>${nxtLbl}</b><br/>• Shop Tier Odds: <b>${oddsStr}</b><br/>• Cost drops -2G after every main wave win`)}</div>`, e);
});
document.getElementById('btnUpgradeAltar').addEventListener('mouseleave', hideTooltip);

document.getElementById('btnEngraveBag').onclick = () => {
  if (state.engraveBag.length === 0) return;
  state.targeting = state.targeting?.type === 'engrave' ? null : { type: 'engrave', bagIndex: 0 };
  renderAll();
};
document.getElementById('btnEngraveBag').addEventListener('mousemove', (e) => {
  if (state.engraveBag.length === 0) return;
  const listHtml = state.engraveBag.map((spRaw, i) => { const sp = locSpoil(spRaw); return `<div>${i + 1}. <b style="color:${sp.color}">${sp.name}</b> — ${sp.desc}</div>`; }).join('');
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">${pick(`待裝備刻印背包 (${state.engraveBag.length})`, `Engraving Bag (${state.engraveBag.length})`)}</div><div style="margin-top:4px;">${listHtml}</div>`, e);
});
document.getElementById('btnEngraveBag').addEventListener('mouseleave', hideTooltip);

document.getElementById('banishBadge').style.cursor = 'help';
document.getElementById('banishBadge').addEventListener('mousemove', (e) => {
  const names = [...state.banishedIds].map(id => locUnitName(DATA.unitsById[id]) || id);
  showTooltip(`<div style="color:#FFD43B;font-weight:900;">${pick(`本局已封印單位 (${names.length})`, `Banished Units (${names.length})`)}</div><div style="margin-top:4px;">${names.length > 0 ? names.join(', ') : pick('尚未封印任何單位（點擊商店卡右上「封」即可驅逐）', 'None yet (click "Ban" on a shop card to remove it from the pool)')}</div>`, e);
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
document.getElementById('btnTitleLang').onclick = () => {
  sfx.ensure();
  setLang(isEn() ? 'zh-TW' : 'en');
  applyStaticI18n();
  renderAll();
  showTitleScreen();
};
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
  if (isTutRunActive()) triggerUnlockHintOnce('dup', pick('星界複製器', 'Astral Duplicator'), pick('點選場上或備戰席任一 1★/2★ 單位，立刻複製 1★ 分身加速三合一升星！', 'Click any 1★/2★ unit on the Altar or Bench to clone a 1★ copy for faster merges!'));
  if (state.duplicators <= 0) { sfx.playReject(); showToast(pick('目前沒有星界複製器（可於戰利品三選一取得）', 'No Astral Duplicators left (available from post-wave Spoils).')); return; }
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
  e.target.textContent = t('speedBtn', { spd: state.battleSpeed }, `倍速：${state.battleSpeed}x [X]`);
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
  showToast(pick('已重置教學狀態！直接進入 Run 1 星界祭壇 4 步引導。', 'Tutorial reset! Entering Run 1 4-step Altar onboarding.'), true);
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
      document.getElementById('btnSpeed').textContent = t('speedBtn', { spd: state.battleSpeed }, `倍速：${state.battleSpeed}x [X]`);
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
  else if (e.code === 'KeyD') { if (!isTutCtrlLocked()) rollShop(false); }
  else if (e.code === 'KeyF') { if (tutAllows('freeze')) { state.shopFrozen = !state.shopFrozen; renderAll(); } }
  else if (e.code === 'KeyU') { if (!isTutCtrlLocked()) upgradeAltar(); }
  else if (e.code === 'KeyS' || e.code === 'Delete') sellSelected();
  else if (e.code === 'Enter') { if (!(isTutRunActive() && state.waveIndex === 0 && state.tutStep === 'buy')) startBattle(); }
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
// Safe right-side inset ONLY when actually embedded inside an iframe (e.g. itch.io Follow/Collection overlay)
if (window.self !== window.top) {
  const topBar = document.querySelector('.top-bar');
  if (topBar) topBar.classList.add('embed-safe');
}

// Delegated Balatro-style subtle shop card hover tilt & foil sheen (60fps-safe, single listener pair!)
(function initShopCardTilt() {
  const shopEl = document.getElementById('shopCards');
  if (!shopEl) return;
  let activeCard = null;
  const resetCard = (card) => {
    if (!card) return;
    card.classList.remove('tilting');
    card.style.removeProperty('--rx');
    card.style.removeProperty('--ry');
    card.style.removeProperty('--mx');
    card.style.removeProperty('--my');
  };
  shopEl.addEventListener('pointermove', (e) => {
    const card = e.target.closest('.shop-card');
    if (!card || card.classList.contains('sold') || card.classList.contains('banished')) {
      if (activeCard) { resetCard(activeCard); activeCard = null; }
      return;
    }
    if (activeCard && activeCard !== card) resetCard(activeCard);
    activeCard = card;
    const rect = card.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = ((nx - 0.5) * 11).toFixed(2);
    const rx = ((0.5 - ny) * 11).toFixed(2);
    card.style.setProperty('--rx', `${rx}deg`);
    card.style.setProperty('--ry', `${ry}deg`);
    card.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
    card.classList.add('tilting');
  });
  shopEl.addEventListener('pointerleave', () => {
    if (activeCard) { resetCard(activeCard); activeCard = null; }
  });
})();

loadData().then(() => {
  preloadAllPortraits();
  const prefs = loadGamePrefs();
  if ([1, 2, 3].includes(prefs.defaultBattleSpeed)) {
    state.battleSpeed = prefs.defaultBattleSpeed;
  }
  applyStaticI18n();
  if (!tryRestoreActiveRun()) {
    initNewRun('prometheus');
  } else {
    renderAll();
  }
  showTitleScreen();
}).catch((err) => {
  const hint = window.location.protocol === 'file:'
    ? pick('請勿直接雙擊 file:// 開啟，請雙擊「啟動遊戲_Windows.bat」或執行 node server.js 開啟 http://127.0.0.1:8080/', 'Do not open via file:// — run node server.js or launch 啟動遊戲_Windows.bat and open http://127.0.0.1:8080/')
    : (err?.message || String(err));
  if (window.__showCrashOverlay) window.__showCrashOverlay(hint);
});
