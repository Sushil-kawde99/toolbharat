/**
 * Devanagari (Marathi/Hindi) and Standard Unicode fontkit loader for pdf-lib.
 * Lazy-loads fontkit and Noto Sans Devanagari only when non-Latin characters are detected.
 */

export const NOTO_SANS_DEVANAGARI_URL =
  "https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-devanagari@5.0.8/files/noto-sans-devanagari-devanagari-400-normal.woff";
export const FONTKIT_URL =
  "https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js";

let fontkitLoaded = false;
let devanagariFontBytes = null;

export async function ensureFontkit() {
  if (window.fontkit) return window.fontkit;
  if (!fontkitLoaded) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = FONTKIT_URL;
      script.onload = () => {
        fontkitLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error("Failed to load fontkit library."));
      document.head.appendChild(script);
    });
  }
  return window.fontkit;
}

export function isDevanagariText(text) {
  // Devanagari Unicode Block: U+0900 to U+097F
  return /[\u0900-\u097F]/.test(text || "");
}

export async function loadDevanagariFontBytes() {
  if (devanagariFontBytes) return devanagariFontBytes;
  const resp = await fetch(NOTO_SANS_DEVANAGARI_URL);
  if (!resp.ok) throw new Error("Could not load Devanagari font.");
  const buf = await resp.arrayBuffer();
  devanagariFontBytes = new Uint8Array(buf);
  return devanagariFontBytes;
}
