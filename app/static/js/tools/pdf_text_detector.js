/**
 * PDF Text & Object Detector
 * Extracts raw glyph items via PDF.js, groups them into coherent lines and paragraph blocks,
 * and samples real canvas background colors.
 */

export async function extractAndGroupTextBlocks(pdfJsPage, viewport, canvasCtx) {
  const content = await pdfJsPage.getTextContent({ normalizeWhitespace: true });
  const rawItems = content.items || [];
  if (!rawItems.length) return [];

  const mapped = [];

  for (const item of rawItems) {
    if (!item.str || !item.str.trim()) continue;

    // item.transform: [scaleX, skewY, skewX, scaleY, tx, ty]
    const tx = item.transform;
    const fontHeight = Math.hypot(tx[2], tx[3]) || 12;

    // PDF coords -> Viewport pixels
    const p1 = viewport.convertToViewportPoint(tx[4], tx[5]);
    const p2 = viewport.convertToViewportPoint(tx[4] + item.width, tx[5] + fontHeight);

    const xPx = Math.min(p1[0], p2[0]);
    const yPx = Math.min(p1[1], p2[1]);
    const wPx = Math.max(8, Math.abs(p2[0] - p1[0]));
    const hPx = Math.max(10, Math.abs(p2[1] - p1[1]));

    mapped.push({
      str: item.str,
      fontName: item.fontName || "Helvetica",
      fontSize: fontHeight,
      pdfX: tx[4],
      pdfY: tx[5],
      pdfW: item.width,
      pdfH: fontHeight,
      xPx,
      yPx,
      wPx,
      hPx,
      baselineY: p1[1],
    });
  }

  // Sort top-to-bottom, then left-to-right
  mapped.sort((a, b) => {
    if (Math.abs(a.yPx - b.yPx) > 5) return a.yPx - b.yPx;
    return a.xPx - b.xPx;
  });

  // Group into lines by baseline proximity
  const lines = [];
  let curLine = null;

  for (const it of mapped) {
    if (!curLine) {
      curLine = { ...it, items: [it], text: it.str };
      continue;
    }

    const sameLine = Math.abs(it.baselineY - curLine.baselineY) <= Math.max(4, curLine.fontSize * 0.4);
    const spaceGap = it.xPx - (curLine.xPx + curLine.wPx);

    if (sameLine && spaceGap < curLine.fontSize * 2.5 && spaceGap > -curLine.fontSize * 0.8) {
      curLine.items.push(it);
      curLine.text += (spaceGap > 2 ? " " : "") + it.str;
      const right = Math.max(curLine.xPx + curLine.wPx, it.xPx + it.wPx);
      curLine.wPx = right - curLine.xPx;
      curLine.hPx = Math.max(curLine.hPx, it.hPx);
      curLine.pdfW = Math.max(curLine.pdfW, it.pdfX + it.pdfW - curLine.pdfX);
    } else {
      lines.push(curLine);
      curLine = { ...it, items: [it], text: it.str };
    }
  }
  if (curLine) lines.push(curLine);

  // Group consecutive lines into paragraph blocks
  const blocks = [];
  let curBlock = null;

  for (const ln of lines) {
    if (!curBlock) {
      curBlock = { ...ln, lines: [ln], text: ln.text };
      continue;
    }

    const lineGap = ln.yPx - (curBlock.yPx + curBlock.hPx);
    const samePara = lineGap >= -2 && lineGap <= ln.fontSize * 1.6;
    const sameFont = Math.abs(ln.fontSize - curBlock.fontSize) <= 3;

    if (samePara && sameFont) {
      curBlock.lines.push(ln);
      curBlock.text += "\n" + ln.text;
      const newX = Math.min(curBlock.xPx, ln.xPx);
      const newRight = Math.max(curBlock.xPx + curBlock.wPx, ln.xPx + ln.wPx);
      curBlock.xPx = newX;
      curBlock.wPx = newRight - newX;
      curBlock.hPx = ln.yPx + ln.hPx - curBlock.yPx;
    } else {
      blocks.push(curBlock);
      curBlock = { ...ln, lines: [ln], text: ln.text };
    }
  }
  if (curBlock) blocks.push(curBlock);

  // Normalize into 0..1 bounding boxes relative to viewport & sample canvas background
  const vpW = viewport.width;
  const vpH = viewport.height;

  return blocks.map((b, idx) => {
    const xNorm = Math.max(0, b.xPx / vpW);
    const yNorm = Math.max(0, b.yPx / vpH);
    const wNorm = Math.min(1 - xNorm, b.wPx / vpW);
    const hNorm = Math.min(1 - yNorm, b.hPx / vpH);

    const bgColor = sampleCanvasBackground(canvasCtx, b.xPx, b.yPx, b.wPx, b.hPx);

    return {
      id: `tb-${idx + 1}`,
      type: "existing_text",
      origText: b.text,
      currentText: b.text,
      x: xNorm,
      y: yNorm,
      w: wNorm,
      h: hNorm,
      fontSize: Math.round(b.fontSize),
      fontName: b.fontName,
      color: "#0f172a",
      bgColor,
      edited: false,
      deleted: false,
      strategy: "B", // Strategy B (cover & replace) or A (true stream remove)
      lines: b.lines,
      pdfX: b.pdfX,
      pdfY: b.pdfY,
      pdfW: b.pdfW,
      pdfH: b.pdfH,
    };
  });
}

/**
 * Sample true background color around text bounding box to seamlessly cover
 * even tinted, shaded or off-white documents.
 */
export function sampleCanvasBackground(ctx, xPx, yPx, wPx, hPx) {
  if (!ctx) return "#ffffff";
  try {
    const sampleX = Math.max(0, Math.floor(xPx - 4));
    const sampleY = Math.max(0, Math.floor(yPx - 4));
    const pixel = ctx.getImageData(sampleX, sampleY, 1, 1).data;
    const r = pixel[0];
    const g = pixel[1];
    const b = pixel[2];
    const toHex = (c) => c.toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  } catch (_) {
    return "#ffffff";
  }
}
