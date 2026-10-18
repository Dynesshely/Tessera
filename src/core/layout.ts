/**
 * 网格布局：预置模板（含跨格）+ 自定义等分网格，以及格子矩形的计算。
 *
 * 坐标系：所有矩形都在**画布像素坐标**下计算（左上为原点），
 * 画布尺寸 = 输出比例 × 输出宽度，所以同一套矩形既能用于预览也能用于导出。
 */

export interface CellSpec {
  /** 列起点（0 基） */
  c: number;
  /** 行起点（0 基） */
  r: number;
  /** 横向跨越列数 */
  cs: number;
  /** 纵向跨越行数 */
  rs: number;
}

export interface LayoutTemplate {
  id: string;
  name: string;
  cols: number;
  rows: number;
  cells: CellSpec[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const t = (id: string, name: string, cols: number, rows: number, cells: CellSpec[]): LayoutTemplate => ({
  id,
  name,
  cols,
  rows,
  cells,
});

const row = (r: number, cols: number): CellSpec[] =>
  Array.from({ length: cols }, (_, c) => ({ c, r, cs: 1, rs: 1 }));

export const TEMPLATES: LayoutTemplate[] = [
  t('1x1', '单图', 1, 1, [{ c: 0, r: 0, cs: 1, rs: 1 }]),
  t('2x1', '左右两格', 2, 1, [
    { c: 0, r: 0, cs: 1, rs: 1 },
    { c: 1, r: 0, cs: 1, rs: 1 },
  ]),
  t('1x2', '上下两格', 1, 2, [
    { c: 0, r: 0, cs: 1, rs: 1 },
    { c: 0, r: 1, cs: 1, rs: 1 },
  ]),
  t('2x2', '田字 4 格', 2, 2, [...row(0, 2), ...row(1, 2)]),
  t('3x1', '三横条', 3, 1, row(0, 3)),
  t('1x3', '三竖条', 1, 3, [
    { c: 0, r: 0, cs: 1, rs: 1 },
    { c: 0, r: 1, cs: 1, rs: 1 },
    { c: 0, r: 2, cs: 1, rs: 1 },
  ]),
  t('2x3', '竖版六格', 2, 3, [...row(0, 2), ...row(1, 2), ...row(2, 2)]),
  t('3x2', '横版六格', 3, 2, [...row(0, 3), ...row(1, 3)]),
  t('3x3', '九宫格', 3, 3, [...row(0, 3), ...row(1, 3), ...row(2, 3)]),
  t('4x4', '十六宫格', 4, 4, [...row(0, 4), ...row(1, 4), ...row(2, 4), ...row(3, 4)]),
  // —— 跨格布局：一格占多行/多列 ——
  t('left-big', '左大右二', 2, 2, [
    { c: 0, r: 0, cs: 1, rs: 2 },
    { c: 1, r: 0, cs: 1, rs: 1 },
    { c: 1, r: 1, cs: 1, rs: 1 },
  ]),
  t('right-big', '左二右大', 2, 2, [
    { c: 0, r: 0, cs: 1, rs: 1 },
    { c: 0, r: 1, cs: 1, rs: 1 },
    { c: 1, r: 0, cs: 1, rs: 2 },
  ]),
  t('top-big', '上大下二', 2, 2, [
    { c: 0, r: 0, cs: 2, rs: 1 },
    { c: 0, r: 1, cs: 1, rs: 1 },
    { c: 1, r: 1, cs: 1, rs: 1 },
  ]),
  t('bottom-big', '上二下大', 2, 2, [
    { c: 0, r: 0, cs: 1, rs: 1 },
    { c: 1, r: 0, cs: 1, rs: 1 },
    { c: 0, r: 1, cs: 2, rs: 1 },
  ]),
  t('left-1x3', '左大右三', 2, 3, [
    { c: 0, r: 0, cs: 1, rs: 3 },
    { c: 1, r: 0, cs: 1, rs: 1 },
    { c: 1, r: 1, cs: 1, rs: 1 },
    { c: 1, r: 2, cs: 1, rs: 1 },
  ]),
  t('top-1x3', '上大下三', 3, 2, [
    { c: 0, r: 0, cs: 3, rs: 1 },
    ...row(1, 3),
  ]),
  t('center-big', '中格突出', 3, 3, [
    ...row(0, 3),
    { c: 0, r: 1, cs: 1, rs: 1 },
    { c: 1, r: 1, cs: 1, rs: 2 },
    { c: 2, r: 1, cs: 1, rs: 1 },
    { c: 0, r: 2, cs: 1, rs: 1 },
    { c: 2, r: 2, cs: 1, rs: 1 },
  ]),
];

export function findTemplate(id: string): LayoutTemplate | undefined {
  return TEMPLATES.find((x) => x.id === id);
}

/**
 * 单轴上限 200、总格数上限 10000（100×100）。
 * 这不是产品意义上的"限制"，纯粹是防呆：手滑输入 9999 会把 rects 撑到上亿个对象而卡死标签页。
 * 实际使用（哪怕 50×50 的照片墙）都远在阈值之内。
 */
export const MAX_GRID_AXIS = 200;
export const MAX_GRID_CELLS = 10000;

export function normalizeGrid(cols: number, rows: number): { cols: number; rows: number } {
  let c = Math.max(1, Math.min(MAX_GRID_AXIS, Math.round(Number(cols) || 1)));
  let r = Math.max(1, Math.min(MAX_GRID_AXIS, Math.round(Number(rows) || 1)));
  if (c * r > MAX_GRID_CELLS) {
    // 按比例回缩，保持用户想要的形状（200×200 → 100×100，而不是 50×200）
    const k = Math.sqrt(MAX_GRID_CELLS / (c * r));
    c = Math.max(1, Math.floor(c * k));
    r = Math.max(1, Math.floor(r * k));
    while (c * r > MAX_GRID_CELLS) {
      if (c >= r) c -= 1;
      else r -= 1;
    }
  }
  return { cols: Math.max(1, c), rows: Math.max(1, r) };
}

/** 自定义等分网格 */
export function uniformGrid(cols: number, rows: number): LayoutTemplate {
  const { cols: c, rows: r } = normalizeGrid(cols, rows);
  const cells: CellSpec[] = [];
  for (let row = 0; row < r; row++) {
    for (let col = 0; col < c; col++) cells.push({ c: col, r: row, cs: 1, rs: 1 });
  }
  return { id: `custom-${c}x${r}`, name: `自定义 ${c}×${r}`, cols: c, rows: r, cells };
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function emptyInsets(): Insets {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

/**
 * 计算所有格子的画布坐标矩形。
 * 轨道等分，gap 是格与格之间的间距；insets 是画布四边的留白（可分别设置）。
 */
export function computeRects(
  tpl: LayoutTemplate,
  canvasW: number,
  canvasH: number,
  insets: Insets,
  gap: number,
): Rect[] {
  const innerW = Math.max(1, canvasW - insets.left - insets.right);
  const innerH = Math.max(1, canvasH - insets.top - insets.bottom);
  const maxGapX = tpl.cols > 1 ? (innerW * 0.9) / (tpl.cols - 1) : 0;
  const maxGapY = tpl.rows > 1 ? (innerH * 0.9) / (tpl.rows - 1) : 0;
  const gx = Math.max(0, Math.min(gap, maxGapX));
  const gy = Math.max(0, Math.min(gap, maxGapY));
  const trackW = (innerW - gx * (tpl.cols - 1)) / tpl.cols;
  const trackH = (innerH - gy * (tpl.rows - 1)) / tpl.rows;

  return tpl.cells.map((cell) => ({
    x: insets.left + cell.c * (trackW + gx),
    y: insets.top + cell.r * (trackH + gy),
    w: trackW * cell.cs + gx * (cell.cs - 1),
    h: trackH * cell.rs + gy * (cell.rs - 1),
  }));
}

/** 画布比例预设（含常用打印尺寸） */
export interface RatioPreset {
  label: string;
  w: number;
  h: number;
  group: '屏幕' | '照片' | '打印';
}

export const RATIO_PRESETS: RatioPreset[] = [
  { label: '1:1', w: 1, h: 1, group: '屏幕' },
  { label: '4:3', w: 4, h: 3, group: '屏幕' },
  { label: '3:4', w: 3, h: 4, group: '屏幕' },
  { label: '16:9', w: 16, h: 9, group: '屏幕' },
  { label: '9:16', w: 9, h: 16, group: '屏幕' },
  { label: '16:10', w: 16, h: 10, group: '屏幕' },
  { label: '3:2', w: 3, h: 2, group: '照片' },
  { label: '2:3', w: 2, h: 3, group: '照片' },
  { label: '4:5', w: 4, h: 5, group: '照片' },
  { label: '5:4', w: 5, h: 4, group: '照片' },
  { label: '5:7', w: 5, h: 7, group: '照片' },
  { label: '7:5', w: 7, h: 5, group: '照片' },
  { label: 'A4', w: 210, h: 297, group: '打印' },
  { label: 'A4 横', w: 297, h: 210, group: '打印' },
  { label: '6寸', w: 2, h: 3, group: '打印' },
  { label: '7寸', w: 5, h: 7, group: '打印' },
  { label: '8寸', w: 4, h: 5, group: '打印' },
];
