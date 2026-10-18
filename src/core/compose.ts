/**
 * 合成与导出：把 N 张图按格子矩形画进一张画布。
 * 预览与导出走同一个函数，只差一个 scale —— 所见即所得。
 */
import type { Insets, Rect } from './layout';
import type { SourceImage } from './images';

export interface CellState {
  /** 该格使用的图片 id；null = 空格 */
  imageId: string | null;
  /** 取景平移，归一化到 [-1, 1]（1 = 顶到可平移范围的边界） */
  panX: number;
  panY: number;
  /** 在 cover/contain 基础上的额外缩放，>= 1 */
  zoom: number;
  fit: 'cover' | 'contain';
}

export type WatermarkDensity = 'sparse' | 'medium' | 'dense';

export interface StyleState {
  gap: number;
  insets: Insets;
  radius: number;
  background: string;
  backgroundImageId: string | null;
}

export interface WatermarkState {
  enabled: boolean;
  text: string;
  size: number;
  opacity: number;
  angle: number;
  density: WatermarkDensity;
  color: string;
}

export interface ComposeInput {
  canvasW: number;
  canvasH: number;
  rects: Rect[];
  cells: CellState[];
  images: Map<string, SourceImage>;
  style: StyleState;
  watermark: WatermarkState;
  /** 预览态：画空格占位、选中框、悬停框 */
  preview: boolean;
  selected?: number | null;
  hover?: number | null;
}

export interface ImageTransform {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  maxPanX: number;
  maxPanY: number;
}

/**
 * 计算一张图在某个矩形里的落点（cover/contain + 平移 + 缩放）。
 * 交互层用它算"最多能平移多少"，渲染层用它画图 —— 两边必须一致。
 */
export function imageTransform(cell: CellState, rect: Rect, img: SourceImage, extraZoom = 1): ImageTransform {
  const zoom = Math.max(1, cell.zoom) * extraZoom;
  const iw = img.width;
  const ih = img.height;
  const scale =
    cell.fit === 'contain'
      ? Math.min(rect.w / iw, rect.h / ih) * zoom
      : Math.max(rect.w / iw, rect.h / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const maxPanX = Math.max(0, (dw - rect.w) / 2);
  const maxPanY = Math.max(0, (dh - rect.h) / 2);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return {
    dx: cx - dw / 2 + clamp(cell.panX, -1, 1) * maxPanX,
    dy: cy - dh / 2 + clamp(cell.panY, -1, 1) * maxPanY,
    dw,
    dh,
    maxPanX,
    maxPanY,
  };
}

/** 该格图片在当前矩形下的绘制缩放（canvas px / image px）。用于推导"原图分辨率"。 */
export function cellDrawScale(cell: CellState, rect: Rect, img: SourceImage): number {
  if (!img.width) return 0;
  return imageTransform(cell, rect, img).dw / img.width;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function roundRectPath(ctx: CanvasRenderingContext2D, r: Rect, radius: number): void {
  const rad = Math.max(0, Math.min(radius, Math.min(r.w, r.h) / 2));
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, rad);
}

/** 把整幅作品画到 ctx（ctx 需要已经建立好画布坐标变换） */
export function drawComposition(ctx: CanvasRenderingContext2D, input: ComposeInput): void {
  const { canvasW, canvasH, rects, cells, images, style, watermark, preview } = input;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, canvasW, canvasH);
  ctx.clip();

  // 背景色（'transparent' = 不铺底，PNG 导出时保留透明）
  if (style.background !== 'transparent') {
    ctx.fillStyle = style.background;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  // 背景图（cover 铺满整张画布）
  const bgImg = style.backgroundImageId ? images.get(style.backgroundImageId) : undefined;
  if (bgImg) {
    const scale = Math.max(canvasW / bgImg.width, canvasH / bgImg.height);
    const dw = bgImg.width * scale;
    const dh = bgImg.height * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bgImg.bitmap, (canvasW - dw) / 2, (canvasH - dh) / 2, dw, dh);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  rects.forEach((rect, i) => {
    const cell = cells[i];
    if (!cell) return;
    const img = cell.imageId ? images.get(cell.imageId) : undefined;

    ctx.save();
    roundRectPath(ctx, rect, style.radius);
    ctx.clip();

    if (img) {
      const tr = imageTransform(cell, rect, img);
      ctx.drawImage(img.bitmap, tr.dx, tr.dy, tr.dw, tr.dh);
    } else if (preview) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    ctx.restore();

    if (preview && !img) {
      ctx.save();
      const rad = Math.max(0, Math.min(style.radius, Math.min(rect.w, rect.h) / 2));
      ctx.beginPath();
      ctx.roundRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, rad);
      ctx.setLineDash([9, 7]);
      ctx.strokeStyle = 'rgba(148,163,184,0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      const label = `${i + 1}`;
      ctx.font = `600 ${Math.max(14, Math.min(rect.w, rect.h) * 0.22)}px 'Tessera Sans', system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(148,163,184,0.5)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.restore();
    }
  });

  if (watermark.enabled && watermark.text.trim()) {
    drawWatermark(ctx, watermark, canvasW, canvasH);
  }

  if (preview) {
    const hi = input.selected ?? null;
    const hov = input.hover ?? null;
    for (const idx of [hov, hi]) {
      if (idx === null || idx === undefined || !rects[idx]) continue;
      const rect = rects[idx]!;
      const isSelected = idx === hi;
      ctx.save();
      const rad = Math.max(0, Math.min(style.radius, Math.min(rect.w, rect.h) / 2));
      ctx.beginPath();
      ctx.roundRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, rad);
      ctx.strokeStyle = isSelected ? 'rgba(251,191,36,0.95)' : 'rgba(125,211,252,0.7)';
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.stroke();
      ctx.restore();
    }
    if (input.selected !== null && input.selected !== undefined) {
      const rect = rects[input.selected];
      if (rect) {
        ctx.save();
        ctx.fillStyle = 'rgba(251,191,36,0.95)';
        ctx.beginPath();
        ctx.arc(rect.x + 14, rect.y + 14, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  wm: WatermarkState,
  canvasW: number,
  canvasH: number,
): void {
  const stepY = wm.size * (wm.density === 'dense' ? 4.2 : wm.density === 'medium' ? 8 : 15);
  const stepXFactor = wm.density === 'dense' ? 1.15 : wm.density === 'medium' ? 1.8 : 3.2;

  ctx.save();
  ctx.globalAlpha = clamp(wm.opacity, 0.02, 1);
  ctx.fillStyle = wm.color;
  ctx.font = `600 ${wm.size}px 'Tessera Sans', system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.rotate((wm.angle * Math.PI) / 180);
  const diag = Math.hypot(canvasW, canvasH);
  const textW = ctx.measureText(wm.text).width;
  const stepX = Math.max(textW * stepXFactor, wm.size * 2.5);
  for (let y = -diag / 2; y <= diag / 2; y += stepY) {
    for (let x = -diag / 2; x <= diag / 2; x += stepX) {
      ctx.fillText(wm.text, x, y);
    }
  }
  ctx.restore();
}

export interface ComposeResultOptions {
  canvasW: number;
  canvasH: number;
  rects: Rect[];
  cells: CellState[];
  images: Map<string, SourceImage>;
  style: StyleState;
  watermark: WatermarkState;
  /** JPEG 没有 alpha 通道：导出前先铺白底 */
  flatten?: boolean;
}

/** 导出用的离屏画布（不含选中框、空格占位） */
export function composeToCanvas(opts: ComposeResultOptions): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.round(opts.canvasW);
  cv.height = Math.round(opts.canvasH);
  const ctx = cv.getContext('2d')!;
  if (opts.flatten) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
  }
  drawComposition(ctx, { ...opts, preview: false });
  return cv;
}

export type ExportFormat = 'png' | 'jpeg';

export async function canvasToBlob(cv: HTMLCanvasElement, format: ExportFormat, quality: number): Promise<Blob> {
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, type, quality));
  if (!blob) throw new Error('导出失败：浏览器拒绝编码该画布');
  return blob;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function timestampName(prefix = 'tessera'): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
