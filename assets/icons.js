// Bespoke Cel-Shaded Dark-Cute SVG Icon Library (Zero System Emojis!)
// Crisp thick #140B0C strokes matching Pantheon Eclipse art direction.

const wrap = (body, size = 16, cls = 'ui-ico') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

export const UI_ICONS = {
  atk: (s = 14) => wrap(`<path d="M19 3L10 12M19 3L15 3M19 3L19 7M6 14L10 18M4 20L8 16" stroke="#FFD43B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`, s),
  hp: (s = 14) => wrap(`<path d="M12 20.5C12 20.5 4 15.2 4 9.5C4 6.5 6.4 4.5 9 4.5C10.6 4.5 11.6 5.4 12 6.4C12.4 5.4 13.4 4.5 15 4.5C17.6 4.5 20 6.5 20 9.5C20 15.2 12 20.5 12 20.5Z" fill="#FF6B6B" stroke="#140B0C" stroke-width="2"/>`, s),
  spd: (s = 14) => wrap(`<path d="M13 2L4.5 13H11L10 22L19.5 11H13L13 2Z" fill="#66D9E8" stroke="#140B0C" stroke-width="1.8" stroke-linejoin="round"/>`, s),
  shield: (s = 14) => wrap(`<path d="M12 3L5 6V11.5C5 16 8 19.6 12 21C16 19.6 19 16 19 11.5V6L12 3Z" fill="#74C0FC" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`, s),
  coin: (s = 15) => wrap(`<circle cx="12" cy="12" r="9" fill="#FFD43B" stroke="#140B0C" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="#F59F00"/><path d="M12 8.5V15.5" stroke="#140B0C" stroke-width="2" stroke-linecap="round"/>`, s),
  lock: (s = 22) => wrap(`<rect x="5" y="11" width="14" height="10" rx="2.5" fill="#3B2421" stroke="#6E4E48" stroke-width="2"/><path d="M8 11V7.5C8 5.3 9.8 3.5 12 3.5C14.2 3.5 16 5.3 16 7.5V11" stroke="#6E4E48" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16" r="1.6" fill="#6E4E48"/>`, s, 'lock-ico'),
  map: (s = 14) => wrap(`<path d="M3 6L9 3.5L15 6L21 3.5V18L15 20.5L9 18L3 20.5V6Z" fill="#74C0FC" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M9 3.5V18M15 6V20.5" stroke="#140B0C" stroke-width="1.6"/>`, s),
  codex: (s = 14) => wrap(`<path d="M5 4H17C18.1 4 19 4.9 19 6V20H7C5.9 20 5 19.1 5 18V4Z" fill="#FFD43B" stroke="#140B0C" stroke-width="2"/><path d="M9 8H15M9 12H15" stroke="#140B0C" stroke-width="2" stroke-linecap="round"/>`, s),
  rift: (s = 14) => wrap(`<path d="M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9L12 2Z" fill="#D0BFFF" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`, s),
  dup: (s = 14) => wrap(`<rect x="4" y="8" width="11" height="12" rx="2" fill="#38D9A9" stroke="#140B0C" stroke-width="2"/><rect x="9" y="4" width="11" height="12" rx="2" fill="#96F2D7" stroke="#140B0C" stroke-width="2"/>`, s),
  soundOn: (s = 14) => wrap(`<path d="M4 9H8L13 5V19L8 15H4V9Z" fill="#FFF5EA" stroke="#140B0C" stroke-width="1.8" stroke-linejoin="round"/><path d="M16.5 8.5C18 10 18 14 16.5 15.5M19 6C21.5 8.8 21.5 15.2 19 18" stroke="#FFD43B" stroke-width="2" stroke-linecap="round"/>`, s),
  soundOff: (s = 14) => wrap(`<path d="M4 9H8L13 5V19L8 15H4V9Z" fill="#8A746E" stroke="#140B0C" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 9L21 15M21 9L16 15" stroke="#FF8787" stroke-width="2.2" stroke-linecap="round"/>`, s),
  gear: (s = 14) => wrap(`<circle cx="12" cy="12" r="3.5" fill="#DFC9B8" stroke="#140B0C" stroke-width="2"/><path d="M12 3V6M12 18V21M3 12H6M18 12H21M5.6 5.6L7.8 7.8M16.2 16.2L18.4 18.4M18.4 5.6L16.2 7.8M7.8 16.2L5.6 18.4" stroke="#DFC9B8" stroke-width="2.2" stroke-linecap="round"/>`, s),
  home: (s = 14) => wrap(`<path d="M4 11L12 4L20 11V20H14V14H10V20H4V11Z" fill="#FFF5EA" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`, s),
  rotate: (s = 14) => wrap(`<path d="M19 12A7 7 0 1 1 16.5 6.6M19 4V8H15" stroke="#FFF5EA" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`, s),
  terrainNexus: (s = 12) => wrap(`<path d="M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9Z" fill="#140B0C"/>`, s),
  terrainAbyss: (s = 12) => wrap(`<path d="M2 12C5 6.5 19 6.5 22 12C19 17.5 5 17.5 2 12Z" fill="#140B0C"/><circle cx="12" cy="12" r="3" fill="#38D9A9"/>`, s),
  terrainBastion: (s = 12) => wrap(`<path d="M12 3L5 6V12C5 16.5 8 19.5 12 21C16 19.5 19 16.5 19 12V6L12 3Z" fill="#140B0C"/>`, s),
};

const DOMAIN_PATHS = {
  thunder:    `<path d="M13 2L5 13H11.5L10.5 22L19 11H12.5L13 2Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`,
  underworld: `<circle cx="12" cy="10.5" r="6.5" fill="COLOR" stroke="#140B0C" stroke-width="2"/><rect x="8.5" y="15.5" width="7" height="4.5" rx="1.5" fill="COLOR" stroke="#140B0C" stroke-width="2"/><circle cx="9.8" cy="10" r="1.4" fill="#140B0C"/><circle cx="14.2" cy="10" r="1.4" fill="#140B0C"/>`,
  solar:      `<circle cx="12" cy="12" r="5" fill="COLOR" stroke="#140B0C" stroke-width="2"/><path d="M12 2V5M12 19V22M2 12H5M19 12H22M5 5L7.2 7.2M16.8 16.8L19 19M19 5L16.8 7.2M7.2 16.8L5 19" stroke="COLOR" stroke-width="2.4" stroke-linecap="round"/>`,
  trickster:  `<path d="M4 7C4 5 8 4 12 4C16 4 20 5 20 7V13C20 17.5 16 20 12 20C8 20 4 17.5 4 13V7Z" fill="COLOR" stroke="#140B0C" stroke-width="2"/><path d="M8 10L10.5 11.5M16 10L13.5 11.5M8.5 15.5Q12 18 15.5 15.5" stroke="#140B0C" stroke-width="2" stroke-linecap="round"/>`,
  behemoth:   `<path d="M6 19C6 11 9 5 12 4C15 5 18 11 18 19L15 15L12 19L9 15L6 19Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`,
  forge:      `<path d="M4 9H17V13L13 15V19H17V21H7V19H11V15L6 13L4 9Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M16 4L20 8L18 10L14 6L16 4Z" fill="#FFD43B" stroke="#140B0C" stroke-width="1.6"/>`,
  order:      `<path d="M12 4V19M6 8H18M6 8L4 14H8L6 8ZM18 8L16 14H20L18 8ZM8 19H16" stroke="COLOR" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  plague:     `<path d="M12 3C12 3 6 10.5 6 14.5C6 18 8.7 21 12 21C15.3 21 18 18 18 14.5C18 10.5 12 3 12 3Z" fill="COLOR" stroke="#140B0C" stroke-width="2"/>`,
  tempest:    `<path d="M3 15C5.5 12 8.5 12 11 15C13.5 18 16.5 18 21 14M4 10C7 7 10 7 13 10C15.5 12.5 18 12.5 21 9.5" stroke="COLOR" stroke-width="2.6" stroke-linecap="round"/>`,
  eldritch:   `<path d="M2 12C5.5 6 18.5 6 22 12C18.5 18 5.5 18 2 12Z" fill="COLOR" stroke="#140B0C" stroke-width="2"/><ellipse cx="12" cy="12" rx="2.2" ry="4.5" fill="#140B0C"/>`,
  war:        `<path d="M5 19L18 6M14 5H19V10M19 19L6 6M10 5H5V10" stroke="COLOR" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  lunar:      `<path d="M16.5 15.5A7.5 7.5 0 1 1 11 4.2A6 6 0 0 0 16.5 15.5Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`,
  arcane:     `<path d="M12 3L20 12L12 21L4 12L12 3Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8" fill="#FFF5EA" stroke="#140B0C" stroke-width="1.6"/>`,
  chronos:    `<path d="M6 4H18M6 20H18M7 4C7 9 12 10.5 12 12C12 13.5 7 15 7 20M17 4C17 9 12 10.5 12 12C12 13.5 17 15 17 20" stroke="COLOR" stroke-width="2.3" stroke-linecap="round"/>`,
  wild:       `<path d="M5 19C5 10 11 5 19 5C19 13 14 19 5 19Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M5 19L14 10" stroke="#140B0C" stroke-width="2" stroke-linecap="round"/>`,
  bastion:    `<path d="M12 3L5 6V12C5 16.5 8 19.5 12 21C16 19.5 19 16.5 19 12V6L12 3Z" fill="COLOR" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/>`,
  charm:      `<path d="M12 20C12 20 4.5 14.8 4.5 9.5C4.5 6.8 6.7 5 9 5C10.6 5 11.6 5.9 12 6.8C12.4 5.9 13.4 5 15 5C17.3 5 19.5 6.8 19.5 9.5C19.5 14.8 12 20 12 20Z" fill="COLOR" stroke="#140B0C" stroke-width="2"/>`,
  frost:      `<path d="M12 3V21M3 12H21M5.6 5.6L18.4 18.4M18.4 5.6L5.6 18.4" stroke="COLOR" stroke-width="2.4" stroke-linecap="round"/>`,
};

export function getDomainIcon(domainId, color = '#FFD43B', size = 16) {
  const path = (DOMAIN_PATHS[domainId] || DOMAIN_PATHS.arcane).replaceAll('COLOR', color);
  return wrap(path, size, 'dom-ico');
}

// Bespoke Thick-Ink Cel-Shaded SVG Icons for ALL 11 Global Relics, Engravings & Consumables!
const ITEM_PATHS = {
  golden_fleece:     `<path d="M5 10C4 7 6.5 4.5 9.5 5C10.5 3.5 13.5 3.5 14.5 5C17.5 4.5 20 7 19 10C20.5 12 19 15 17 15.5V19.5H13.5V17H10.5V19.5H7V15.5C5 15 3.5 12 5 10Z" fill="#FFD43B" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><circle cx="10" cy="10.5" r="1.4" fill="#FFF5EA"/><circle cx="14.5" cy="9.5" r="1.2" fill="#FFF5EA"/>`,
  cornucopia:        `<path d="M5 17C5 12 9 7 17 5C19 7 18.5 11.5 14.5 14.5C11.5 16.8 8.5 18 5 17Z" fill="#F59F00" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><circle cx="15.5" cy="8.5" r="2.2" fill="#FFD43B" stroke="#140B0C" stroke-width="1.5"/><circle cx="18.5" cy="10.8" r="2" fill="#FF6B6B" stroke="#140B0C" stroke-width="1.5"/><circle cx="17.5" cy="14" r="1.8" fill="#51CF66" stroke="#140B0C" stroke-width="1.5"/>`,
  pandora_box:       `<rect x="4" y="9" width="16" height="11" rx="2" fill="#7950F2" stroke="#140B0C" stroke-width="2"/><path d="M3 9L6 4.5H18L21 9H3Z" fill="#9775FA" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M12 9V20" stroke="#FFD43B" stroke-width="2.2"/><circle cx="12" cy="14" r="2.2" fill="#FFD43B" stroke="#140B0C" stroke-width="1.6"/><path d="M10 4.5L12 2L14 4.5" stroke="#38D9A9" stroke-width="2" stroke-linecap="round"/>`,
  book_of_dead:      `<path d="M5 4H17.5C18.6 4 19.5 4.9 19.5 6V20H6.5C5.4 20 4.5 19.1 4.5 18V4.5Z" fill="#E67700" stroke="#140B0C" stroke-width="2"/><path d="M12 7.5A2.2 2.2 0 1 1 12 11.9A2.2 2.2 0 1 1 12 7.5ZM12 12V17M9.5 14H14.5" stroke="#FFD43B" stroke-width="2" stroke-linecap="round"/>`,
  zeus_bolt_equip:   `<path d="M15.5 2L5.5 12.5H11.5L9.5 22L19.5 11H13.5L15.5 2Z" fill="#FFD43B" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M14 5L9 11.5" stroke="#FFF9DB" stroke-width="1.5" stroke-linecap="round"/>`,
  scarab_cartouche:  `<rect x="6" y="3" width="12" height="18" rx="6" fill="#FF922B" stroke="#140B0C" stroke-width="2"/><circle cx="12" cy="8" r="2.3" fill="#FFD43B" stroke="#140B0C" stroke-width="1.5"/><ellipse cx="12" cy="14" rx="3.4" ry="3.8" fill="#140B0C"/><path d="M12 10.5V17.5M8.5 13H15.5" stroke="#FFD43B" stroke-width="1.4"/>`,
  norse_rune_fury:   `<polygon points="12,2.5 20,7.2 20,16.8 12,21.5 4,16.8 4,7.2" fill="#15AABF" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M10 6.5V17.5M10 11L15 7.5M10 12.5L15.5 16.5" stroke="#E3FAFC" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  astral_duplicator: `<rect x="3.5" y="7.5" width="11.5" height="13" rx="2.2" fill="#0CA678" stroke="#140B0C" stroke-width="2"/><rect x="9" y="3.5" width="11.5" height="13" rx="2.2" fill="#63E6BE" stroke="#140B0C" stroke-width="2"/><path d="M14.7 7.5V12.5M12.2 10H17.2" stroke="#140B0C" stroke-width="2" stroke-linecap="round"/>`,
  hades_helm:        `<path d="M5 13C5 7.8 8.2 4.5 12 4.5C15.8 4.5 19 7.8 19 13V19.5L15 17.5L12 19.5L9 17.5L5 19.5V13Z" fill="#7950F2" stroke="#140B0C" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 12.5H11M13 12.5H15.5" stroke="#38D9A9" stroke-width="2.2" stroke-linecap="round"/><path d="M7 5L5 2.5M17 5L19 2.5" stroke="#D0BFFF" stroke-width="2.2" stroke-linecap="round"/>`,
  draupnir_ring:     `<circle cx="12" cy="12" r="7.2" fill="none" stroke="#140B0C" stroke-width="5.2"/><circle cx="12" cy="12" r="7.2" fill="none" stroke="#FFD43B" stroke-width="2.8"/><circle cx="12" cy="4.8" r="2.2" fill="#66D9E8" stroke="#140B0C" stroke-width="1.5"/>`,
  maat_scales:       `<path d="M12 4V19.5M5.5 8H18.5M8 19.5H16" stroke="#FFD43B" stroke-width="2.4" stroke-linecap="round"/><path d="M5.5 8L3.5 13.5H7.5L5.5 8ZM18.5 8L16.5 13.5H20.5L18.5 8Z" fill="#F59F00" stroke="#140B0C" stroke-width="1.7" stroke-linejoin="round"/>`,
};

export function getItemIcon(itemId, color = '#FFD43B', size = 28) {
  const path = ITEM_PATHS[itemId] || `<path d="M12 3L15 9.5L21.5 12L15 14.5L12 21L9 14.5L2.5 12L9 9.5L12 3Z" fill="${color}" stroke="#140B0C" stroke-width="2"/>`;
  return wrap(path, size, 'item-ico');
}
