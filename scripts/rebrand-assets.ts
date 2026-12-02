/**
 * JOZOUR/SGTX REBRAND — asset pipeline
 * Generates: favicon sizes (32–512 + src/app/icon.png), lockup PNGs
 * (white-bg + transparent), from the uploaded brand files.
 */
import sharp from "sharp";
import fs from "fs";
import path from "path";

const UP = "/home/z/my-project/upload";
const BRAND = "/home/z/my-project/public/brand";
const APP_ICON = "/home/z/my-project/src/app/icon.png";

async function favicons() {
  const src = path.join(UP, "SGTX_Favicon.png"); // 1024×1024 ivory tile
  const sizes: Array<[number, string]> = [
    [512, path.join(BRAND, "icon-512.png")],
    [192, path.join(BRAND, "icon-192.png")],
    [64, path.join(BRAND, "icon-64.png")],
    [48, path.join(BRAND, "icon-48.png")],
    [32, path.join(BRAND, "icon-32.png")],
    [512, APP_ICON],
  ];
  for (const [s, out] of sizes) {
    await sharp(src).resize(s, s, { kernel: "lanczos3" }).png().toFile(out);
    console.log("favicon", s, "->", out);
  }
}

async function lockup() {
  const src = path.join(UP, "SGTX_Powered_by_Jozour_Logo.png"); // 3200×1200 white bg
  // 1. White-background lockup, downscaled
  await sharp(src)
    .resize(1600, 600, { fit: "inside", kernel: "lanczos3" })
    .png()
    .toFile(path.join(BRAND, "jozour-sgtx-lockup.png"));
  console.log("lockup (white) -> public/brand/jozour-sgtx-lockup.png");

  // 2. Transparent version: alpha-key white → transparent with color
  //    un-blending (content is darker than the white matte).
  const { data, info } = await sharp(src)
    .resize(1600, 600, { fit: "inside", kernel: "lanczos3" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const min = Math.min(r, g, b);
    if (min >= 250) {
      // pure white → fully transparent
      out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; out[i + 3] = 0;
    } else {
      const a = (255 - min) / 255; // 0..1
      if (a < 0.04) {
        out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; out[i + 3] = 0;
      } else {
        // un-premultiply from white matte: C' = (C - 255*(1-a)) / a
        out[i] = Math.max(0, Math.min(255, Math.round((r - 255 * (1 - a)) / a)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * (1 - a)) / a)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * (1 - a)) / a)));
        out[i + 3] = Math.round(a * 255);
      }
    }
  }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toFile(path.join(BRAND, "jozour-sgtx-lockup-transparent.png"));
  console.log("lockup (transparent) -> public/brand/jozour-sgtx-lockup-transparent.png");
}

(async () => {
  fs.mkdirSync(BRAND, { recursive: true });
  await favicons();
  await lockup();
  console.log("DONE");
})().catch((e) => { console.error(e); process.exit(1); });
