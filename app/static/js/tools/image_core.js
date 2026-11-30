/**
 * Shared client-side Canvas image processing, binary-search KB compression,
 * contrast cleaning, cover cropping, and name/date stamping for ToolBharat.
 * Zero server uploads — 100% browser execution.
 */

export async function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error("Corrupted or unreadable image dimensions."));
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Unsupported or corrupted image file. Please try JPG, PNG, or WEBP."));
    };
    img.src = url;
  });
}

export function canvasToBlobAsync(canvas, mimeType = "image/jpeg", quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Browser could not encode this image format."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Resize / draw source image onto a target width×height canvas.
 * fitMode: 'contain' | 'cover' | 'stretch'
 */
export function renderResizedCanvas(
  source,
  targetW,
  targetH,
  { fitMode = "stretch", bgColor = "#ffffff", enhanceSignature = 0 } = {}
) {
  const w = Math.max(1, Math.round(targetW));
  const h = Math.max(1, Math.round(targetH));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);
  }

  const sw = source.naturalWidth || source.width;
  const sh = source.naturalHeight || source.height;

  if (fitMode === "cover") {
    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else if (fitMode === "contain") {
    const scale = Math.min(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else {
    ctx.drawImage(source, 0, 0, w, h);
  }

  if (enhanceSignature > 0) {
    cleanSignatureBackground(ctx, w, h, enhanceSignature);
  }
  return canvas;
}

/**
 * Clean shadowy smartphone paper on handwritten signatures / thumb scans toward pure white.
 */
export function cleanSignatureBackground(ctx, width, height, strength = 45) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  const whiteThreshold = 235 - Math.min(120, Math.max(10, strength * 1.4));

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum >= whiteThreshold) {
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
    } else if (strength > 30) {
      // Slightly crisp dark ink strokes
      const boost = Math.max(0.55, 1 - strength / 220);
      d[i] = Math.round(r * boost);
      d[i + 1] = Math.round(g * boost);
      d[i + 2] = Math.round(b * boost);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Stamp clean SSC / NTA / UPSC style Name + Date of Photograph white banner at bottom of photo.
 */
export function stampNameAndDate(canvas, nameText, dateText) {
  const name = (nameText || "").trim();
  const dateStr = (dateText || "").trim();
  if (!name && !dateStr) return;

  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const stripH = Math.max(36, Math.round(h * 0.16));

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, h - stripH, w, stripH);

  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h - stripH);
  ctx.lineTo(w, h - stripH);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = [];
  if (name) lines.push(name.toUpperCase());
  if (dateStr) lines.push(`DOP: ${dateStr}`);

  const fontSize = Math.max(11, Math.min(26, Math.round(stripH * (lines.length === 2 ? 0.34 : 0.45))));
  ctx.font = `700 ${fontSize}px Arial, sans-serif`;

  if (lines.length === 1) {
    ctx.fillText(lines[0], w / 2, h - stripH / 2, w - 12);
  } else {
    ctx.fillText(lines[0], w / 2, h - stripH * 0.68, w - 12);
    ctx.fillText(lines[1], w / 2, h - stripH * 0.28, w - 12);
  }
}

/**
 * Compress a canvas via binary search on JPEG/WEBP quality to stay under targetKb
 * (with optional floor minKb preference and progressive scale fallback if needed for tiny KB targets).
 */
export async function compressCanvasToExactKB(
  sourceCanvas,
  targetKb,
  { mimeType = "image/jpeg", minKb = 0, allowDownscale = true } = {}
) {
  const targetBytes = Math.max(2048, Math.round(targetKb * 1024));
  const minBytes = Math.max(0, Math.round(minKb * 1024));

  // If PNG requested, PNG ignores quality — convert cleanly or warn if oversized
  if (mimeType === "image/png") {
    const blob = await canvasToBlobAsync(sourceCanvas, "image/png", 1);
    return { blob, quality: 1, width: sourceCanvas.width, height: sourceCanvas.height, downscaled: false };
  }

  const searchAtScale = async (canvas) => {
    let low = 0.04;
    let high = 0.98;
    let bestUnder = null;
    let bestQuality = low;

    // Check max quality first in case image is already smaller than target
    const maxBlob = await canvasToBlobAsync(canvas, mimeType, high);
    if (maxBlob.size <= targetBytes) {
      return { blob: maxBlob, quality: high };
    }

    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      const candidate = await canvasToBlobAsync(canvas, mimeType, mid);
      if (candidate.size <= targetBytes) {
        bestUnder = candidate;
        bestQuality = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (!bestUnder) {
      bestUnder = await canvasToBlobAsync(canvas, mimeType, 0.04);
      bestQuality = 0.04;
    }
    return { blob: bestUnder, quality: Number(bestQuality.toFixed(2)) };
  };

  let workingCanvas = sourceCanvas;
  let result = await searchAtScale(workingCanvas);
  let downscaled = false;

  if (allowDownscale) {
    let attempts = 0;
    while (result.blob.size > targetBytes && attempts < 6) {
      const ratio = Math.max(0.55, Math.min(0.88, Math.sqrt(targetBytes / result.blob.size)));
      const nextW = Math.max(80, Math.round(workingCanvas.width * ratio));
      const nextH = Math.max(80, Math.round(workingCanvas.height * ratio));
      if (nextW === workingCanvas.width && nextH === workingCanvas.height) break;
      workingCanvas = renderResizedCanvas(workingCanvas, nextW, nextH, { fitMode: "stretch", bgColor: null });
      result = await searchAtScale(workingCanvas);
      downscaled = true;
      attempts += 1;
    }
  }

  // If image is smaller than minBytes even at max quality, use q=1.0 then valid JPEG COM marker padding
  if (minBytes > 0 && mimeType === "image/jpeg" && result.blob.size < minBytes) {
    const maxQBlob = await canvasToBlobAsync(workingCanvas, "image/jpeg", 1.0);
    if (maxQBlob.size <= targetBytes) {
      result = { blob: maxQBlob, quality: 1.0 };
    }
    if (result.blob.size < minBytes) {
      const targetPadBytes = Math.min(targetBytes - 256, Math.round(minBytes + Math.min(2048, (targetBytes - minBytes) * 0.35)));
      if (targetPadBytes > result.blob.size + 8) {
        const paddedBlob = await padJpegWithComSegment(result.blob, targetPadBytes);
        if (paddedBlob) {
          result = { blob: paddedBlob, quality: result.quality };
        }
      }
    }
  }

  return {
    blob: result.blob,
    quality: result.quality,
    width: workingCanvas.width,
    height: workingCanvas.height,
    downscaled,
  };
}

/**
 * Insert an ISO-standard JPEG COM (0xFF 0xFE) comment segment after SOI (0xFF 0xD8)
 * so tiny signatures/portraits (e.g. 140x60px) meet strict govt portal minimum KB bounds cleanly.
 */
async function padJpegWithComSegment(jpegBlob, desiredTotalBytes) {
  const buf = await jpegBlob.arrayBuffer();
  const orig = new Uint8Array(buf);
  if (orig.length < 4 || orig[0] !== 0xff || orig[1] !== 0xd8) return null;

  let remainingNeeded = desiredTotalBytes - orig.length;
  if (remainingNeeded <= 4) return jpegBlob;

  // Build one or more COM segments (each payload up to 65531 bytes)
  const segments = [];
  while (remainingNeeded > 4) {
    const payloadLen = Math.min(65500, remainingNeeded - 4);
    const totalSegLen = payloadLen + 2; // length includes the 2 length bytes themselves
    const seg = new Uint8Array(4 + payloadLen);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg[2] = (totalSegLen >> 8) & 0xff;
    seg[3] = totalSegLen & 0xff;
    seg.fill(0x20, 4); // clean ASCII space bytes
    segments.push(seg);
    remainingNeeded -= seg.length;
  }

  const totalExtra = segments.reduce((a, s) => a + s.length, 0);
  const merged = new Uint8Array(orig.length + totalExtra);
  merged.set(orig.slice(0, 2), 0); // FF D8 SOI
  let offset = 2;
  for (const s of segments) {
    merged.set(s, offset);
    offset += s.length;
  }
  merged.set(orig.slice(2), offset);
  return new Blob([merged], { type: "image/jpeg" });
}
