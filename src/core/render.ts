/**
 * 画布渲染：背景 → 底板（含虚影/参考线）→ 拼块 → 高亮。
 * 相机：screen = world * scale + offset。
 */
import { PIECE_PAD } from './geometry';
import type { Box } from './geometry';
import type { Puzzle } from './puzzle';

export interface Camera {
  scale: number;
  x: number;
  y: number;
}

export interface SceneOptions {
  /** CSS 像素尺寸 */
  width: number;
  height: number;
  dpr: number;
  showGhost: boolean;
  showGrid: boolean;
  /** 按住空格偷看全图 */
  peek: boolean;
  solved: boolean;
  hoverGroup: number | null;
  /** 悬停拼块对应的"正确位置"参考框 */
  hoverHome: Box | null;
  activeGroup: number | null;
  /** 拖拽中：给活动组加投影 */
  dragging: boolean;
}

export function screenToWorld(cam: Camera, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - cam.x) / cam.scale, y: (sy - cam.y) / cam.scale };
}

export function drawScene(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  puzzle: Puzzle,
  cam: Camera,
  opts: SceneOptions,
): void {
  const { width: vw, height: vh, dpr } = opts;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const bg = ctx.createLinearGradient(0, 0, vw * 0.35, vh);
  bg.addColorStop(0, '#0a1122');
  bg.addColorStop(0.55, '#070b16');
  bg.addColorStop(1, '#0d0f1e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const { width: W, height: H } = puzzle;
  ctx.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * cam.x, dpr * cam.y);
  const px = 1 / cam.scale; // 一个屏幕像素对应的世界长度

  // —— 底板 ——
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 12 * px);
  ctx.fillStyle = 'rgba(255,255,255,0.028)';
  ctx.fill();

  if (opts.showGhost || opts.peek) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, 12 * px);
    ctx.clip();
    ctx.globalAlpha = opts.peek ? 0.45 : 0.18;
    ctx.drawImage(puzzle.source, 0, 0, W, H);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 12 * px);
  ctx.strokeStyle = opts.solved ? 'rgba(251,191,36,0.75)' : 'rgba(148,163,184,0.3)';
  ctx.lineWidth = (opts.solved ? 3 : 1.5) * px;
  ctx.stroke();

  if (opts.solved) {
    ctx.save();
    ctx.shadowColor = 'rgba(251,191,36,0.55)';
    ctx.shadowBlur = 40 * px;
    ctx.strokeStyle = 'rgba(251,191,36,0.5)';
    ctx.lineWidth = 6 * px;
    ctx.stroke();
    ctx.restore();
  }

  if (opts.showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1 * px;
    ctx.setLineDash([6 * px, 6 * px]);
    ctx.beginPath();
    for (const x of puzzle.xs) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (const y of puzzle.ys) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 悬停拼块的目标位置参考框
  if (opts.hoverHome) {
    ctx.save();
    ctx.setLineDash([5 * px, 4 * px]);
    ctx.strokeStyle = 'rgba(251,191,36,0.42)';
    ctx.lineWidth = 1.6 * px;
    ctx.strokeRect(opts.hoverHome.x, opts.hoverHome.y, opts.hoverHome.w, opts.hoverHome.h);
    ctx.restore();
  }

  // —— 拼块（order 末尾在最上层）——
  const view = {
    x: -cam.x / cam.scale - PIECE_PAD,
    y: -cam.y / cam.scale - PIECE_PAD,
    w: vw / cam.scale + PIECE_PAD * 2,
    h: vh / cam.scale + PIECE_PAD * 2,
  };
  const active = opts.activeGroup;
  for (const id of puzzle.order) {
    const p = puzzle.pieces[id];
    if (!p) continue;
    const g = puzzle.groups.get(p.group);
    const dx = g?.dx ?? 0;
    const dy = g?.dy ?? 0;
    const x = p.bbox.x + dx - PIECE_PAD;
    const y = p.bbox.y + dy - PIECE_PAD;
    const w = p.bitmap.width;
    const h = p.bitmap.height;
    if (x > view.x + view.w || y > view.y + view.h || x + w < view.x || y + h < view.y) continue;

    if (opts.hoverGroup !== null && p.group === opts.hoverGroup) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.shadowColor = 'rgba(251,191,36,0.5)';
      ctx.shadowBlur = 18 * px;
      ctx.strokeStyle = 'rgba(251,191,36,0.9)';
      ctx.lineWidth = 2.2 * px;
      ctx.stroke(p.path);
      ctx.restore();
    }
    ctx.drawImage(p.bitmap, x, y, w, h);
  }

  // 拖拽中的组：整体描边，明确"这一坨是一起动的"
  if (active !== null && opts.dragging) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125,211,252,0.85)';
    ctx.lineWidth = 1.8 * px;
    ctx.setLineDash([7 * px, 5 * px]);
    for (const id of puzzle.order) {
      const p = puzzle.pieces[id];
      if (!p || p.group !== active) continue;
      const g = puzzle.groups.get(p.group);
      ctx.save();
      ctx.translate(g?.dx ?? 0, g?.dy ?? 0);
      ctx.stroke(p.path);
      ctx.restore();
    }
    ctx.restore();
  }
}
