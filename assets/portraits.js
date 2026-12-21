// Portrait Asset Registry — 1:1 Chibi Cel-Shaded Biome Pedestal Cards (v0.4 — Zero Crude SVG Fallbacks!)
import { getSpriteDataUri } from './sprites.js';

export const PORTRAIT_FILES = {
  // Allies & Deities (26)
  zeus: './assets/portraits/zeus.jpg',
  thor: './assets/portraits/thor.jpg',
  ra: './assets/portraits/ra.jpg',
  anubis: './assets/portraits/anubis.jpg',
  athena: './assets/portraits/athena.jpg',
  odin: './assets/portraits/odin.jpg',
  mjolnir_altar: './assets/portraits/mjolnir_altar.jpg',
  herald_vessel: './assets/portraits/herald_vessel.jpg',
  fenrir: './assets/portraits/fenrir.jpg',
  hades: './assets/portraits/hades.jpg',
  achilles: './assets/portraits/achilles.jpg',
  heracles: './assets/portraits/heracles.jpg',
  artemis: './assets/portraits/artemis.jpg',
  hephaestus: './assets/portraits/hephaestus.jpg',
  apollo: './assets/portraits/apollo.jpg',
  poseidon: './assets/portraits/poseidon.jpg',
  medusa: './assets/portraits/medusa.jpg',
  aphrodite: './assets/portraits/aphrodite.jpg',
  einherjar: './assets/portraits/einherjar.jpg',
  loki: './assets/portraits/loki.jpg',
  hela: './assets/portraits/hela.jpg',
  mummy_guard: './assets/portraits/mummy_guard.jpg',
  bastet: './assets/portraits/bastet.jpg',
  sekhmet: './assets/portraits/sekhmet.jpg',
  thoth: './assets/portraits/thoth.jpg',
  isis: './assets/portraits/isis.jpg',
  // Enemies & Bosses (8)
  cthulhu: './assets/portraits/cthulhu.jpg',
  hydra: './assets/portraits/hydra.jpg',
  deep_one: './assets/portraits/deep_one.jpg',
  cultist: './assets/portraits/cultist.jpg',
  jotunn: './assets/portraits/jotunn.jpg',
  cerberus: './assets/portraits/cerberus.jpg',
  tentacle: './assets/portraits/tentacle.jpg',
  ammit: './assets/portraits/ammit.jpg',
};

const imgCache = new Map();

export function getPortraitUrl(id) {
  return PORTRAIT_FILES[id] || getSpriteDataUri(id);
}

export function getPortraitImage(id) {
  if (!imgCache.has(id)) {
    const img = new Image();
    img.src = getPortraitUrl(id);
    imgCache.set(id, img);
  }
  return imgCache.get(id);
}

export function preloadAllPortraits() {
  for (const id of Object.keys(PORTRAIT_FILES)) {
    const img = getPortraitImage(id);
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  }
}
