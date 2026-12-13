// Bilingual i18n layer (English / Traditional Chinese) with auto-detection & zero hardcoded duplicates.
// Adding future locales (ja, ko, etc.) only requires adding data/i18n_<locale>.json.

const LANG_STORAGE_KEY = 'pantheon_eclipse_lang_v1';

let currentLang = detectInitialLang();
let enPack = null;

function detectInitialLang() {
  try {
    if (typeof window === 'undefined') return 'zh-TW';
    if (window.location) {
      const p = new URLSearchParams(window.location.search).get('lang');
      if (p === 'en' || p === 'zh-TW') return p;
      if (p === 'zh') return 'zh-TW';
    }
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'zh-TW') return saved;
    }
    if (typeof navigator !== 'undefined' && navigator.language) {
      return navigator.language.toLowerCase().startsWith('zh') ? 'zh-TW' : 'en';
    }
  } catch {
    // Headless fallback
  }
  return 'zh-TW';
}

export function getLang() {
  return currentLang;
}

export function isEn() {
  return currentLang === 'en';
}

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'zh-TW';
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_STORAGE_KEY, currentLang);
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-Hant';
    }
  } catch { /* ignore */ }
  return currentLang;
}

export async function loadI18n() {
  try {
    const res = await fetch('./data/i18n_en.json');
    if (res.ok) enPack = await res.json();
  } catch {
    enPack = null;
  }
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-Hant';
    }
  } catch { /* ignore */ }
  return enPack;
}

export function getEnPack() {
  return enPack;
}

export function t(key, vars = {}, zhFallback = '') {
  let tpl = isEn() ? (enPack?.ui?.[key] ?? zhFallback) : zhFallback;
  if (!tpl) tpl = enPack?.ui?.[key] || key;
  return String(tpl).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

export function pick(zh, en) {
  return isEn() ? en : zh;
}

export function locUnitName(def) {
  if (!def) return '';
  if (!isEn()) return def.name;
  return enPack?.units?.[def.id]?.name || def.en || def.name;
}

export function locUnitPantheon(def) {
  if (!def) return '';
  if (!isEn()) return def.pantheonName;
  return enPack?.units?.[def.id]?.pantheonName || enPack?.pantheons?.[def.pantheon] || def.pantheonName;
}

export function locUnitAbility(def) {
  if (!def) return '';
  if (!isEn()) return def.abilityDesc;
  return enPack?.units?.[def.id]?.abilityDesc || def.abilityDesc;
}

export function locUnitLore(def) {
  if (!def) return '';
  if (!isEn()) return def.lore;
  return enPack?.units?.[def.id]?.lore || def.lore;
}

export function locUnitConduitBody(def) {
  if (!def) return null;
  return enPack?.units?.[def.id] || null;
}

export function locDomainName(d) {
  if (!d) return '';
  if (!isEn()) return d.name;
  return enPack?.domains?.[d.id]?.name || d.en || d.name;
}

export function locDomainDesc(d) {
  if (!d) return '';
  if (!isEn()) return d.bonusDesc;
  return enPack?.domains?.[d.id]?.bonusDesc || d.bonusDesc;
}

export function locZodiac(z) {
  if (!z) return z;
  if (!isEn()) return z;
  const ov = enPack?.zodiacs?.[z.id];
  return ov ? { ...z, ...ov } : z;
}

export function locSpoil(s) {
  if (!s) return s;
  if (!isEn()) return s;
  const ov = enPack?.spoils?.[s.id];
  return ov ? { ...s, ...ov } : s;
}

export function locFate(f) {
  if (!f) return f;
  if (!isEn()) return f;
  const ov = enPack?.fates?.[f.id];
  return ov ? { ...f, ...ov } : f;
}

export function locWave(w) {
  if (!w) return w;
  if (!isEn()) return w;
  const ov = enPack?.waves?.[String(w.wave)];
  if (!ov) return w;
  return { ...w, act: ov.act || w.act, title: ov.title || w.title, banter: ov.banter || w.banter };
}

export function locEnemyName(enemy) {
  if (!enemy) return '';
  if (!isEn()) return enemy.name;
  return enPack?.enemies?.[enemy.id] || enemy.name;
}

export function locReinforceBanner(waveNum, fallback) {
  if (!isEn()) return fallback;
  return enPack?.waves?.[String(waveNum)]?.reinforceBanner || 'Abyssal Reinforcements have arrived!';
}

export function locAltarLabel(level, zhFallback) {
  if (!isEn()) return zhFallback;
  return enPack?.altarLabels?.[String(level)] || zhFallback;
}

export function locTierLabel(tier, zhFallback) {
  if (!isEn()) return zhFallback;
  return enPack?.tiers?.[String(tier)] || zhFallback;
}

export function locTerrain(type, zhObj) {
  if (!isEn()) return zhObj;
  const ov = enPack?.terrain?.[type];
  return ov ? { ...zhObj, ...ov } : zhObj;
}

export function locAvatar(av) {
  if (!av) return av;
  if (!isEn()) return av;
  const ov = enPack?.avatars?.[av.id];
  return ov ? { ...av, ...ov } : av;
}

export function locShopBadge(badge) {
  if (!badge || !isEn()) return badge;
  return enPack?.shopBadges?.[badge] || badge;
}

export function locBranch(br) {
  if (!br) return br;
  if (!isEn()) return br;
  const ov = enPack?.sideBranches?.[br.id];
  if (!ov) return br;
  return {
    ...br,
    name: ov.name || br.name,
    tag: ov.tag || br.tag,
    rewardRelic: locSpoil(br.rewardRelic),
    eliteWave: locWave(br.eliteWave),
    chapters: (br.chapters || []).map((ch, i) => ({
      ...ch,
      title: ov.chapters?.[i]?.title || ch.title,
      dialogue: ov.chapters?.[i]?.dialogue || ch.dialogue,
    })),
    choices: (br.choices || []).map((ch, i) => ({
      ...ch,
      label: ov.choices?.[i]?.label || ch.label,
      sub: ov.choices?.[i]?.sub || ch.sub,
    })),
  };
}
