const fs = require('fs');
const path = require('path');

function loadSharp() {
  try {
    return require('sharp');
  } catch {
    const npmCacheRoot = path.join(process.env.HOME || '/root', '.npm', '_npx');
    if (fs.existsSync(npmCacheRoot)) {
      for (const entry of fs.readdirSync(npmCacheRoot)) {
        const candidate = path.join(npmCacheRoot, entry, 'node_modules', 'sharp');
        if (fs.existsSync(candidate)) {
          return require(candidate);
        }
      }
    }
    throw new Error('Paket sharp tidak ditemukan untuk memproses ikon Android.');
  }
}

const ADAPTIVE_DENSITIES = [
  { folder: 'mipmap-mdpi', size: 108 },
  { folder: 'mipmap-hdpi', size: 162 },
  { folder: 'mipmap-xhdpi', size: 216 },
  { folder: 'mipmap-xxhdpi', size: 324 },
  { folder: 'mipmap-xxxhdpi', size: 432 },
];

const LEGACY_DENSITIES = [
  { folder: 'mipmap-mdpi', size: 48 },
  { folder: 'mipmap-hdpi', size: 72 },
  { folder: 'mipmap-xhdpi', size: 96 },
  { folder: 'mipmap-xxhdpi', size: 144 },
  { folder: 'mipmap-xxxhdpi', size: 192 },
];

const ADAPTIVE_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;

async function main() {
  const sharp = loadSharp();
  const resDir = path.resolve('android', 'app', 'src', 'main', 'res');
  const bgSrc = path.resolve('public', 'android-icon-bg.png');
  const fgSrc = path.resolve('public', 'android-icon-fg.png');

  if (!fs.existsSync(resDir)) {
    throw new Error(`Direktori res Android tidak ditemukan: ${resDir}`);
  }
  if (!fs.existsSync(bgSrc) || !fs.existsSync(fgSrc)) {
    throw new Error('Aset public/android-icon-bg.png atau public/android-icon-fg.png tidak ditemukan.');
  }

  // 1. Write full-bleed opaque adaptive background & centered enlarged adaptive foreground (108dp canvas)
  for (const { folder, size } of ADAPTIVE_DENSITIES) {
    const dir = path.join(resDir, folder);
    fs.mkdirSync(dir, { recursive: true });

    await sharp(bgSrc)
      .resize(size, size, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
      .removeAlpha()
      .png({ compressionLevel: 9 })
      .toFile(path.join(dir, 'ic_launcher_background.png'));

    await sharp(fgSrc)
      .resize(size, size, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 },
        kernel: sharp.kernel.lanczos3,
      })
      .png({ compressionLevel: 9 })
      .toFile(path.join(dir, 'ic_launcher_foreground.png'));
  }

  // 2. Build 1024x1024 opaque full-bleed legacy master with enlarged KG (~76% width)
  // Using full-bleed opaque legacy ic_launcher.png ensures OEM masks (circle/squircle/teardrop)
  // never expose transparent padding borders as black or white cuts on Android < 8 or custom themes.
  const legacyFg1024 = await sharp(fgSrc)
    .trim()
    .resize(778, 406, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .toBuffer();

  const legacyMasterBuffer = await sharp(bgSrc)
    .resize(1024, 1024, { fit: 'cover' })
    .composite([{ input: legacyFg1024, gravity: 'center' }])
    .removeAlpha()
    .png()
    .toBuffer();

  for (const { folder, size } of LEGACY_DENSITIES) {
    const dir = path.join(resDir, folder);
    fs.mkdirSync(dir, { recursive: true });

    // Full-bleed opaque ic_launcher.png (zero padding rim)
    await sharp(legacyMasterBuffer)
      .resize(size, size, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
      .removeAlpha()
      .png({ compressionLevel: 9 })
      .toFile(path.join(dir, 'ic_launcher.png'));

    // Precision edge-to-edge circular ic_launcher_round.png (zero padding rim)
    const radius = size / 2;
    const circleSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
        `<circle cx="${radius}" cy="${radius}" r="${radius}" fill="#ffffff"/>` +
      `</svg>`
    );

    const legacyResized = await sharp(legacyMasterBuffer)
      .resize(size, size, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
      .ensureAlpha()
      .toBuffer();

    await sharp(legacyResized)
      .composite([{ input: circleSvg, blend: 'dest-in' }])
      .png({ compressionLevel: 9 })
      .toFile(path.join(dir, 'ic_launcher_round.png'));
  }

  // 3. Rewrite adaptive icon XMLs WITHOUT <inset android:inset="16.7%" />
  // Removing the inset prevents the 16.7% transparent gap around the background that causes
  // black edge slivers on Xiaomi MIUI, Samsung, and parallax launchers, and keeps the enlarged KG intact.
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anydpiDir, { recursive: true });
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), ADAPTIVE_ICON_XML, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), ADAPTIVE_ICON_XML, 'utf8');

  // Remove any fallback flat-color override so the gradient mipmap background is always used
  const fallbackBgXml = path.join(resDir, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(fallbackBgXml)) {
    fs.unlinkSync(fallbackBgXml);
  }

  console.log('Successfully finalized precision Android adaptive & legacy icons without inset borders.');
}

main().catch((err) => {
  console.error('Failed to finalize Android icons:', err);
  process.exit(1);
});
