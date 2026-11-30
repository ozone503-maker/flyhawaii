// One-off: turns the downloaded USGS NAIP Plus orthophoto of the FlashTown property
// into public/art/flashtown-aerial.webp (1024x1024, soft feathered edges in the alpha
// channel so it blends into the Sentinel-2 terrain). Source and license: public/art/flashtown-aerial.json
//   node scripts/bake-flashtown-aerial.mjs path/to/download.jpg
import sharp from 'sharp';

const src = process.argv[2];
if (!src) { console.error('usage: node scripts/bake-flashtown-aerial.mjs <download.jpg>'); process.exit(1); }
const S = 1024, FEATHER = 0.16, GAIN = [1.5, 1.35, 1.45]; // fraction of the half-size that fades out
const { data } = await sharp(src).resize(S, S, { fit: 'fill' }).gamma(2.2, 1.9).modulate({ brightness: 1.3, saturation: 1.1 })
  .removeAlpha().raw().toBuffer({ resolveWithObject: true });
const out = Buffer.alloc(S * S * 4);
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// Jessie wants the property lush: brown dirt, dry grass and bare clearings get regraded to
// rainforest green. Rooftops (bright or grey), blue and pink stay as they are.
function greenUp(r0, g0, b0) {
  // the NAIP Plus tile comes out with a strong blue-magenta cast (forest reads teal, dirt
  // reads mauve). Pull it back toward natural color on everything but bright roofs.
  const v0 = Math.max(r0, g0, b0) / 255, cw = 1 - smooth((v0 - 0.55) / 0.2);
  const r = Math.min(255, r0 * (1 - 0.08 * cw)), g = Math.min(255, g0 * (1 + 0.25 * cw)), b = Math.min(255, b0 * (1 - 0.4 * cw));
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  if (mx < 0.04 || d < 0.025) return [r, g, b].map(Math.round);
  let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60; if (h < 0) h += 360;
  const sat = d / mx, val = mx;
  // brown and tan: hue about 0 to 75 degrees, not a bright roof
  const hueW = h <= 75 ? 1 - smooth((h - 55) / 20) : 0;
  const roofW = 1 - smooth((val - 0.62) / 0.15);
  const w = hueW * roofW * smooth(sat / 0.12);
  if (w <= 0) return [r, g, b].map(Math.round);
  // target: a rainforest green with the same brightness
  const L = 0.3 * R + 0.59 * G + 0.11 * B;
  const tg = [L * 0.62, L * 1.32, L * 0.55].map((c) => Math.min(1, c));
  return [R, G, B].map((c, k) => Math.round(255 * (c * (1 - w) + tg[k] * w)));
}
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const u = Math.abs((x + 0.5) / S * 2 - 1), v = Math.abs((y + 0.5) / S * 2 - 1);
  const d = Math.pow(Math.pow(u, 4) + Math.pow(v, 4), 0.25); // rounded square
  const a = smooth((1 - d) / FEATHER);
  const i = (y * S + x), o = i * 4;
  const [r, g, b] = greenUp(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  // match the mean color of the Sentinel-2 terrain around it (about 51, 77, 49)
  out[o] = Math.min(255, Math.round(r * GAIN[0])); out[o + 1] = Math.min(255, Math.round(g * GAIN[1])); out[o + 2] = Math.min(255, Math.round(b * GAIN[2])); out[o + 3] = Math.round(a * 255);
}
await sharp(out, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 82, alphaQuality: 60 }).toFile('public/art/flashtown-aerial.webp');
console.log('wrote public/art/flashtown-aerial.webp');
