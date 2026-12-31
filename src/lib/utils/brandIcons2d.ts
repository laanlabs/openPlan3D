/** Product-specific 2D top-down architectural drawings for retail brand SKUs (Canvas2D / SVG / DXF safe). */

import { getBrandProductBySku, resolveBrandVisualKind } from './brandCatalog';

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/**
 * Draw a product-specific top-down icon when `sku` matches a real retail product.
 * Returns `true` if drawn, so `furnitureIcons.ts` can fall back cleanly otherwise.
 */
export function drawBrandFurnitureIcon2d(
  ctx: CanvasRenderingContext2D,
  sku: string,
  w: number,
  d: number,
  color: string,
  strokeColor: string,
  paper = '#ffffff',
): boolean {
  const product = getBrandProductBySku(sku);
  if (!product) return false;
  const kind = resolveBrandVisualKind(product);
  const fill = (color || product.color) + 'b0';
  const fillSoft = (color || product.color) + '60';
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;

  if (kind === 'sofa_kivik' || kind === 'sofa_nordic') {
    const armW = kind === 'sofa_kivik' ? w * 0.17 : w * 0.09;
    const backD = d * 0.28;
    // Frame & seat
    ctx.fillStyle = fillSoft;
    rr(ctx, -w / 2, -d / 2, w, d, 3);
    ctx.fill();
    ctx.stroke();
    // Wide flat armrests (KIVIK) or slim arms
    ctx.fillStyle = fill;
    ctx.fillRect(-w / 2, -d / 2, armW, d);
    ctx.strokeRect(-w / 2, -d / 2, armW, d);
    ctx.fillRect(w / 2 - armW, -d / 2, armW, d);
    ctx.strokeRect(w / 2 - armW, -d / 2, armW, d);
    // Back cushions
    ctx.fillRect(-w / 2 + armW, -d / 2, w - armW * 2, backD);
    ctx.strokeRect(-w / 2 + armW, -d / 2, w - armW * 2, backD);
    // Seat cushion dividers (3 for wide, 2 for loveseat)
    const seats = w > 185 ? 3 : 2;
    const seatW = (w - armW * 2) / seats;
    for (let i = 1; i < seats; i++) {
      const sx = -w / 2 + armW + seatW * i;
      line(ctx, sx, -d / 2, sx, d / 2);
    }
    return true;
  }

  if (kind === 'sofa_l_chaise') {
    const armW = w * 0.09;
    const mainD = d * 0.56;
    const chaiseW = w * 0.36;
    ctx.fillStyle = fillSoft;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -d / 2);
    ctx.lineTo(w / 2, -d / 2);
    ctx.lineTo(w / 2, d / 2);
    ctx.lineTo(w / 2 - chaiseW, d / 2);
    ctx.lineTo(w / 2 - chaiseW, -d / 2 + mainD);
    ctx.lineTo(-w / 2, -d / 2 + mainD);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fillRect(-w / 2, -d / 2, w, mainD * 0.3);
    ctx.strokeRect(-w / 2, -d / 2, w, mainD * 0.3);
    ctx.fillRect(-w / 2, -d / 2, armW, mainD);
    ctx.strokeRect(-w / 2, -d / 2, armW, mainD);
    ctx.fillRect(w / 2 - armW, -d / 2, armW, d);
    ctx.strokeRect(w / 2 - armW, -d / 2, armW, d);
    line(ctx, w / 2 - chaiseW, -d / 2 + mainD * 0.3, w / 2 - chaiseW, -d / 2 + mainD);
    line(ctx, -w / 2 + (w - chaiseW) / 2, -d / 2 + mainD * 0.3, -w / 2 + (w - chaiseW) / 2, -d / 2 + mainD);
    return true;
  }

  if (kind === 'chair_wingback') {
    ctx.fillStyle = fill;
    rr(ctx, -w / 2, -d / 2, w, d, 6);
    ctx.fill();
    ctx.stroke();
    // Signature side wings curving forward
    ctx.fillStyle = fillSoft;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, -d * 0.42);
    ctx.quadraticCurveTo(-w * 0.52, d * 0.12, -w * 0.36, d * 0.25);
    ctx.lineTo(-w * 0.36, -d * 0.18);
    ctx.lineTo(w * 0.36, -d * 0.18);
    ctx.lineTo(w * 0.36, d * 0.25);
    ctx.quadraticCurveTo(w * 0.52, d * 0.12, w * 0.48, -d * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    line(ctx, -w * 0.28, -d * 0.18, -w * 0.28, d * 0.46);
    line(ctx, w * 0.28, -d * 0.18, w * 0.28, d * 0.46);
    return true;
  }

  if (kind === 'chair_poang') {
    // Bentwood side rails
    ctx.fillStyle = '#c4a47c';
    ctx.fillRect(-w / 2, -d * 0.46, w * 0.11, d * 0.92);
    ctx.strokeRect(-w / 2, -d * 0.46, w * 0.11, d * 0.92);
    ctx.fillRect(w / 2 - w * 0.11, -d * 0.46, w * 0.11, d * 0.92);
    ctx.strokeRect(w / 2 - w * 0.11, -d * 0.46, w * 0.11, d * 0.92);
    // Suspended seat pad + headrest bolster
    ctx.fillStyle = fill;
    rr(ctx, -w * 0.39, -d * 0.42, w * 0.78, d * 0.84, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = paper;
    rr(ctx, -w * 0.32, -d * 0.36, w * 0.64, d * 0.18, 3);
    ctx.fill();
    ctx.stroke();
    return true;
  }

  if (kind === 'chair_boucle') {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, d) * 0.47, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.arc(0, d * 0.08, Math.min(w, d) * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return true;
  }

  if (kind === 'table_coffee_oval') {
    ctx.fillStyle = fill;
    rr(ctx, -w / 2, -d / 2, w, d, Math.min(w, d) * 0.42);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = strokeColor + '50';
    line(ctx, -w * 0.35, -d * 0.16, w * 0.35, -d * 0.16);
    line(ctx, -w * 0.38, d * 0.14, w * 0.38, d * 0.14);
    return true;
  }

  if (kind === 'shelf_kallax') {
    ctx.fillStyle = fill;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    const pad = Math.min(w, d) * 0.12;
    ctx.fillStyle = paper;
    const cols = 4;
    const cellW = (w - pad * (cols + 1)) / cols;
    for (let i = 0; i < cols; i++) {
      ctx.fillRect(-w / 2 + pad + i * (cellW + pad), -d / 2 + pad, cellW, d - pad * 2);
      ctx.strokeRect(-w / 2 + pad + i * (cellW + pad), -d / 2 + pad, cellW, d - pad * 2);
    }
    return true;
  }

  if (kind === 'wardrobe_tall' || kind === 'sideboard_doors' || kind === 'tv_unit_modern' || kind === 'dresser_wide') {
    ctx.fillStyle = fill;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    const panels = kind === 'wardrobe_tall' ? 3 : kind === 'tv_unit_modern' ? 3 : 2;
    for (let i = 1; i < panels; i++) {
      const x = -w / 2 + (w / panels) * i;
      line(ctx, x, d * 0.25, x, d / 2);
    }
    line(ctx, -w * 0.45, d * 0.38, w * 0.45, d * 0.38);
    return true;
  }

  if (kind === 'office_chair_mesh') {
    // 5-star radial base visible under seat
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      line(ctx, 0, 0, Math.cos(a) * w * 0.48, Math.sin(a) * d * 0.48);
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = fill;
    rr(ctx, -w * 0.34, -d * 0.32, w * 0.68, d * 0.64, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = strokeColor;
    rr(ctx, -w * 0.36, -d * 0.42, w * 0.72, d * 0.16, 4);
    ctx.fill();
    return true;
  }

  if (kind === 'bath_shower') {
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    // Walk-in glass panel line
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    line(ctx, -w / 2, d / 2 - 2, w * 0.18, d / 2 - 2);
    ctx.lineWidth = 1;
    // Rain head + linear drain
    ctx.strokeStyle = strokeColor;
    ctx.beginPath();
    ctx.arc(0, -d * 0.2, Math.min(w, d) * 0.11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-w * 0.32, d * 0.26, w * 0.64, 3);
    return true;
  }

  if (kind === 'bath_vanity') {
    ctx.fillStyle = fillSoft;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    ctx.fillStyle = paper;
    rr(ctx, -w * 0.34, -d * 0.28, w * 0.68, d * 0.58, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, d) * 0.08, 0, Math.PI * 2);
    ctx.stroke();
    return true;
  }

  if (kind === 'pergola_slatted') {
    ctx.fillStyle = fillSoft;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    const slats = 10;
    for (let i = 1; i < slats; i++) {
      const y = -d / 2 + (d / slats) * i;
      line(ctx, -w / 2, y, w / 2, y);
    }
    const post = Math.min(w, d) * 0.07;
    ctx.fillStyle = strokeColor;
    for (const [px, py] of [[-w / 2, -d / 2], [w / 2 - post, -d / 2], [-w / 2, d / 2 - post], [w / 2 - post, d / 2 - post]]) {
      ctx.fillRect(px, py, post, post);
    }
    return true;
  }

  if (kind === 'bed_platform' || kind === 'bed_panel') {
    ctx.fillStyle = fillSoft;
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.strokeRect(-w / 2, -d / 2, w, d);
    ctx.fillStyle = fill;
    ctx.fillRect(-w / 2, -d / 2, w, d * 0.09);
    ctx.strokeRect(-w / 2, -d / 2, w, d * 0.09);
    ctx.fillStyle = paper;
    const pw = w * 0.36;
    rr(ctx, -w * 0.42, -d * 0.36, pw, d * 0.18, 4);
    ctx.fill();
    ctx.stroke();
    rr(ctx, w * 0.06, -d * 0.36, pw, d * 0.18, 4);
    ctx.fill();
    ctx.stroke();
    line(ctx, -w * 0.48, -d * 0.08, w * 0.48, -d * 0.08);
    return true;
  }

  return false;
}
