// Builds a clean, standalone static playtest bundle (folder + zip) with ZERO npm runtime dependencies.
// Usage: npm run build:playtest

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GAME_VERSION, GAME_VERSION_TAG } from '../engine/version.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const distRoot = path.join(rootDir, 'dist');
const outDir = path.join(distRoot, 'pantheon-eclipse-playtest');
const zipPath = path.join(distRoot, `pantheon-eclipse-playtest-${GAME_VERSION_TAG}.zip`);

const COPY_FILES = ['index.html', 'main.js', 'styles.css', 'server.js', 'package.json'];
const COPY_DIRS = ['assets', 'data', 'engine', 'ui'];

const EXCLUDE_REL_PREFIXES = ['assets/bg/capsules', 'assets/bg/title_bg_legacy'];

function copyRecursive(src, dst, relBase = '') {
  const stat = fs.statSync(src);
  const normRel = relBase.replace(/\\/g, '/');
  if (EXCLUDE_REL_PREFIXES.some(p => normRel === p || normRel.startsWith(p + '/') || normRel.startsWith(p))) return;
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      const nextRel = normRel ? `${normRel}/${entry}` : entry;
      copyRecursive(path.join(src, entry), path.join(dst, entry), nextRel);
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const f of COPY_FILES) {
  copyRecursive(path.join(rootDir, f), path.join(outDir, f), f);
}
for (const d of COPY_DIRS) {
  copyRecursive(path.join(rootDir, d), path.join(outDir, d), d);
}

// Task 008a: Slim down dist/ runtime JPEGs (512px portraits, 1280px backdrops) without touching full-res git masters!
let imgOptimized = false;
{
  const pyCode = [
    'import glob, os, sys',
    'from PIL import Image',
    'root = sys.argv[1]',
    'n = 0',
    'for f in glob.glob(os.path.join(root, "assets", "portraits", "*.jpg")):',
    '    im = Image.open(f).convert("RGB")',
    '    if im.width > 512: im = im.resize((512, 512), Image.Resampling.LANCZOS)',
    '    im.save(f, "JPEG", quality=82, optimize=True)',
    '    n += 1',
    'for f in glob.glob(os.path.join(root, "assets", "bg", "*.jpg")):',
    '    im = Image.open(f).convert("RGB")',
    '    if im.width > 1280:',
    '        nh = int(im.height * (1280 / im.width))',
    '        im = im.resize((1280, nh), Image.Resampling.LANCZOS)',
    '    im.save(f, "JPEG", quality=84, optimize=True)',
    '    n += 1',
    'print(f"Optimized {n} runtime JPEGs")',
  ].join('\n');
  for (const pyBin of ['python', 'python3']) {
    const res = spawnSync(pyBin, ['-c', pyCode, outDir], { encoding: 'utf8' });
    if (res.status === 0) {
      imgOptimized = true;
      break;
    }
  }
}

// Flip IS_PLAYTEST_BUILD = true inside the exported bundle only (dev repo stays false!)
const cfgPath = path.join(outDir, 'engine', 'config.js');
const cfgRaw = fs.readFileSync(cfgPath, 'utf8');
const cfgPlaytest = cfgRaw.replace(
  /export const IS_PLAYTEST_BUILD\s*=\s*false;/,
  'export const IS_PLAYTEST_BUILD = true;'
);
fs.writeFileSync(cfgPath, cfgPlaytest, 'utf8');

// Add a 1-click Windows launcher batch file (works with Node OR Python, zero npm install needed!)
const winBat = `@echo off
chcp 65001 >nul
echo ======================================================
echo   神蝕：逆弒拉萊耶 PANTHEON ECLIPSE (${GAME_VERSION_TAG} 外部試玩版)
echo ======================================================
echo 正在啟動本機伺服器並開啟瀏覽器 http://127.0.0.1:8080/ ...
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://127.0.0.1:8080/
  node server.js
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://127.0.0.1:8080/
  python -m http.server 8080 --bind 127.0.0.1
  goto :eof
)
echo 找不到 Node.js 或 Python，請將此資料夾上傳至 itch.io 或以任一本機靜態伺服器開啟 index.html。
pause
`;
fs.writeFileSync(path.join(outDir, '啟動遊戲_Windows.bat'), winBat, 'utf8');

const playtestReadme = `# 《神蝕：逆弒拉萊耶》PANTHEON ECLIPSE (${GAME_VERSION_TAG} 外部試玩版)

## 兩種啟動方式（免裝任何 npm 套件）
1. **網頁直接開玩（推薦）**：
   - 若於 itch.io 等網頁平台遊玩，直接點擊「Run Game」即可。
   - 若於本機解壓遊玩（Windows），直接雙擊 **\`啟動遊戲_Windows.bat\`** 即會自動開啟瀏覽器。
2. **指令行啟動本機伺服器**：
   - 若已安裝 Node.js：於此資料夾執行 \`node server.js\`，打開 http://127.0.0.1:8080/
   - 若已安裝 Python：於此資料夾執行 \`python -m http.server 8080\`，打開 http://127.0.0.1:8080/

> 註：現代瀏覽器會限制 \`file://\` 直接載入 ES Modules 與 JSON，請務必透過本機伺服器或網頁平台開啟。

## 回饋方式
- 結束一局後，可點擊結算畫面的 **「複製本局數據」**（純本機 JSON，不含任何個人資料，絕不自動上傳），貼給開發者即可協助平衡與體驗打磨！
`;
fs.writeFileSync(path.join(outDir, 'README_PLAYTEST.txt'), playtestReadme, 'utf8');

// Zero-dependency pure Node.js ZIP writer (works identically on Windows, macOS, Linux!)
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function walkFiles(dir, base = '') {
  let list = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (fs.statSync(full).isDirectory()) list = list.concat(walkFiles(full, rel));
    else list.push({ full, rel });
  }
  return list;
}
function writeZipArchive(srcDir, dstZip) {
  const files = walkFiles(srcDir);
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  for (const { full, rel } of files) {
    const raw = fs.readFileSync(full);
    const comp = zlib.deflateRawSync(raw, { level: 6 });
    const crc = crc32(raw);
    const nameBuf = Buffer.from(rel, 'utf8');
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034B50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lh.writeUInt16LE(8, 8); // Deflate
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    localChunks.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014B50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centralChunks.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const centralSize = centralChunks.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054B50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  fs.writeFileSync(dstZip, Buffer.concat([...localChunks, ...centralChunks, eocd]));
  return files.length;
}

if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
const fileCount = writeZipArchive(outDir, zipPath);
const zipKb = (fs.statSync(zipPath).size / 1024).toFixed(1);

console.log(`✅ Playtest build generated (${GAME_VERSION_TAG}, version=${GAME_VERSION}, ${fileCount} files):`);
console.log(`   Folder: ${outDir}`);
console.log(`   Zip:    ${zipPath} (${zipKb} KB)`);
