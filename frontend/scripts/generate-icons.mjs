/**
 * Generates the PWA icon set from the Ledgerly mark (mirrors src/components/logo.tsx).
 *
 * Usage: node scripts/generate-icons.mjs
 * Outputs: public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "public", "icons");

const NAVY = "#101C2C";
const GREEN = "#168568";

/** The Ledgerly glyph in a 24×24 viewBox (same geometry as <Logo/>). */
function glyph(fillPrimary, fillSecondary, fillTertiary) {
  return `
    <rect x="3" y="4" width="18" height="4.6" rx="1.6" fill="${fillPrimary}"/>
    <rect x="3" y="11" width="11.5" height="3.4" rx="1.5" fill="${fillSecondary}"/>
    <path d="M13.5 19.2 17 15.4l2.4 2 2.1-3.6" stroke="${fillPrimary}" stroke-width="2.1"
          stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="3" y="17" width="7.4" height="3.4" rx="1.5" fill="${fillTertiary}"/>
  `;
}

/**
 * @param {number} size canvas size
 * @param {{ maskable?: boolean, apple?: boolean }} opts
 *   maskable: full-bleed square, glyph inside the 80% safe zone.
 *   apple: full-bleed square (iOS applies its own corners), normal glyph size.
 */
function iconSvg(size, opts = {}) {
  const { maskable = false, apple = false } = opts;
  const fullBleed = maskable || apple;
  const rx = fullBleed ? 0 : Math.round(size * 0.26);
  // Glyph scale: 62% of canvas normally; ~44% for maskable safe zone.
  const glyphSize = Math.round(size * (maskable ? 0.44 : apple ? 0.6 : 0.62));
  const offset = (size - glyphSize) / 2;
  const scale = glyphSize / 24;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${rx}" fill="${NAVY}"/>
    <g transform="translate(${offset} ${offset}) scale(${scale})">
      ${glyph(GREEN, "rgba(255,255,255,0.9)", "rgba(255,255,255,0.55)")}
    </g>
  </svg>`;
}

async function writePng(name, svg) {
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(OUT_DIR, name));
  console.log(`wrote ${name}`);
}

await mkdir(OUT_DIR, { recursive: true });
await writePng("icon-192.png", iconSvg(192));
await writePng("icon-512.png", iconSvg(512));
await writePng("icon-maskable-512.png", iconSvg(512, { maskable: true }));
await writePng("apple-touch-icon.png", iconSvg(180, { apple: true }));

// SVG favicon for the browser tab (mirrors the mark; served as /icon.svg).
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">
  <rect width="48" height="48" rx="12.5" fill="${NAVY}"/>
  <g transform="translate(7.7 7.7) scale(1.433)">
    ${glyph(GREEN, "rgba(255,255,255,0.9)", "rgba(255,255,255,0.55)")}
  </g>
</svg>`;
const { writeFile } = await import("node:fs/promises");
await writeFile(path.join(ROOT, "src", "app", "icon.svg"), faviconSvg, "utf8");
console.log("wrote src/app/icon.svg");
