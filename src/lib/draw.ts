import { CANVAS_H, CANVAS_W, type DrawOp } from '../../shared/protocol';

export const PAPER = '#fffdf5';

export function resetCanvas(ctx: CanvasRenderingContext2D) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function strokeStyle(ctx: CanvasRenderingContext2D, color: string, size: number, eraser: boolean) {
  ctx.strokeStyle = eraser ? PAPER : color;
  ctx.fillStyle = eraser ? PAPER : color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, size: number, eraser: boolean) {
  strokeStyle(ctx, color, size, eraser);
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, Math.PI * 2);
  ctx.fill();
}

/** Draw segments continuing from (fromX, fromY) through flat point list `pts`. */
export function drawSegments(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  pts: number[],
  color: string,
  size: number,
  eraser: boolean,
) {
  if (pts.length < 2) return;
  strokeStyle(ctx, color, size, eraser);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

export function drawStroke(ctx: CanvasRenderingContext2D, op: Extract<DrawOp, { k: 'stroke' }>) {
  const p = op.p;
  if (p.length < 2) return;
  drawDot(ctx, p[0], p[1], op.c, op.s, op.e);
  drawSegments(ctx, p[0], p[1], p.slice(2), op.c, op.s, op.e);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Scanline flood fill with a little tolerance so anti-aliased edges don't leave halos. */
export function floodFill(ctx: CanvasRenderingContext2D, sx: number, sy: number, hex: string) {
  sx = Math.floor(sx);
  sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= CANVAS_W || sy >= CANVAS_H) return;
  const img = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const d = img.data;
  const W = CANVAS_W;
  const H = CANVAS_H;
  const start = (sy * W + sx) * 4;
  const tr = d[start], tg = d[start + 1], tb = d[start + 2];
  const [fr, fg, fb] = hexToRgb(hex);
  if (Math.abs(tr - fr) + Math.abs(tg - fg) + Math.abs(tb - fb) < 6) return;
  const TOL = 96;
  const seen = new Uint8Array(W * H);
  const match = (i: number) => {
    const o = i * 4;
    return Math.abs(d[o] - tr) + Math.abs(d[o + 1] - tg) + Math.abs(d[o + 2] - tb) <= TOL;
  };
  const paint = (i: number) => {
    const o = i * 4;
    d[o] = fr; d[o + 1] = fg; d[o + 2] = fb; d[o + 3] = 255;
    seen[i] = 1;
  };
  const stack: number[] = [sx, sy];
  while (stack.length) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    let i = y * W + x;
    while (x >= 0 && !seen[i] && match(i)) { x--; i--; }
    x++; i++;
    let up = false, down = false;
    while (x < W && !seen[i] && match(i)) {
      paint(i);
      if (y > 0) {
        const u = i - W;
        if (!seen[u] && match(u)) { if (!up) { stack.push(x, y - 1); up = true; } } else up = false;
      }
      if (y < H - 1) {
        const dn = i + W;
        if (!seen[dn] && match(dn)) { if (!down) { stack.push(x, y + 1); down = true; } } else down = false;
      }
      x++; i++;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function renderOp(ctx: CanvasRenderingContext2D, op: DrawOp) {
  if (op.k === 'stroke') drawStroke(ctx, op);
  else if (op.k === 'fill') floodFill(ctx, op.x, op.y, op.c);
  else resetCanvas(ctx);
}

export function replay(ctx: CanvasRenderingContext2D, ops: DrawOp[]) {
  resetCanvas(ctx);
  for (const op of ops) renderOp(ctx, op);
}

export type Tool = 'brush' | 'eraser' | 'fill';
