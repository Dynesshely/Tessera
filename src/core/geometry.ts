/**
 * 拼图块的几何：凹凸边缘曲线 + 路径 + 包围盒。
 *
 * 关键设计——**共享边只生成一次（绝对世界坐标）**：
 * 相邻两块的公共边是同一条物理曲线，右块按相反方向遍历即可得到互补的凹陷，
 * 因此不存在"两块边缘对不上"的裂缝。凸起方向用外法线定义：
 * 边界按顺时针遍历时，N = (uy, -ux) 恒为外法线，amp > 0 即向外凸。
 */
import type { Rng } from './rng';

export interface Pt {
  x: number;
  y: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface CubicSeg {
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  x: number;
  y: number;
}
export interface EdgeCurve {
  from: Pt;
  to: Pt;
  segs: CubicSeg[];
}

/** 拼块位图的留白：容纳投影、内圈高光与外描边。 */
export const PIECE_PAD = 14;

/**
 * 归一化的凸起轮廓（u 沿边 0→1，v 沿外法线 0→1），8 段三次贝塞尔。
 * 左半与右半严格镜像；含颈部收窄 + 头部外扩（undercut），也就是真实拼图的手感来源。
 */
const TAB_PROFILE: readonly (readonly number[])[] = [
  [0.12, 0.0, 0.24, 0.0, 0.36, 0.0],
  [0.39, 0.05, 0.42, 0.12, 0.42, 0.2],
  [0.44, 0.36, 0.18, 0.44, 0.24, 0.62],
  [0.26, 0.84, 0.38, 0.95, 0.5, 1.0],
  [0.62, 0.95, 0.74, 0.84, 0.76, 0.62],
  [0.82, 0.44, 0.56, 0.36, 0.58, 0.2],
  [0.58, 0.12, 0.61, 0.05, 0.64, 0.0],
  [0.76, 0.0, 0.88, 0.0, 1.0, 0.0],
];

/** 直线边（外框或 amp = 0），用一条三次贝塞尔表达，保持数据结构统一。 */
function straightEdge(a: Pt, b: Pt): EdgeCurve {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    from: a,
    to: b,
    segs: [
      {
        c1x: a.x + dx / 3,
        c1y: a.y + dy / 3,
        c2x: a.x + (dx * 2) / 3,
        c2y: a.y + (dy * 2) / 3,
        x: b.x,
        y: b.y,
      },
    ],
  };
}

/** 由 a→b 生成一条边；amp 为有符号凸起高度（正=沿外法线凸出）。 */
export function buildEdge(a: Pt, b: Pt, amp: number): EdgeCurve {
  if (!amp) return straightEdge(a, b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = uy;
  const ny = -ux;
  const at = (u: number, v: number): Pt => ({
    x: a.x + ux * u * len + nx * v * amp,
    y: a.y + uy * u * len + ny * v * amp,
  });
  const segs: CubicSeg[] = [];
  for (const seg of TAB_PROFILE) {
    const [c1u, c1v, c2u, c2v, eu, ev] = seg as unknown as number[];
    const c1 = at(c1u!, c1v!);
    const c2 = at(c2u!, c2v!);
    const e = at(eu!, ev!);
    segs.push({ c1x: c1.x, c1y: c1.y, c2x: c2.x, c2y: c2.y, x: e.x, y: e.y });
  }
  return { from: a, to: b, segs };
}

/** 反向遍历同一条曲线（相邻块共用物理边，方向相反）。 */
export function reverseCurve(curve: EdgeCurve): EdgeCurve {
  const nodes: Pt[] = [curve.from, ...curve.segs.map((s) => ({ x: s.x, y: s.y }))];
  const segs: CubicSeg[] = [];
  for (let i = curve.segs.length - 1; i >= 0; i--) {
    const s = curve.segs[i]!;
    const start = nodes[i]!;
    segs.push({ c1x: s.c2x, c1y: s.c2y, c2x: s.c1x, c2y: s.c1y, x: start.x, y: start.y });
  }
  return { from: nodes[nodes.length - 1]!, to: curve.from, segs };
}

/** 把一条边追加进 Path2D（move = 该边是子路径起点）。 */
export function appendCurve(path: Path2D, curve: EdgeCurve, move: boolean): void {
  if (move) path.moveTo(curve.from.x, curve.from.y);
  for (const s of curve.segs) path.bezierCurveTo(s.c1x, s.c1y, s.c2x, s.c2y, s.x, s.y);
}

export function curvePoints(curve: EdgeCurve): Pt[] {
  const pts: Pt[] = [curve.from, curve.to];
  for (const s of curve.segs) {
    pts.push({ x: s.c1x, y: s.c1y }, { x: s.c2x, y: s.c2y }, { x: s.x, y: s.y });
  }
  return pts;
}

export function unionBox(points: readonly Pt[], pad = 0): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

/**
 * 生成网格线坐标（归一化 → 像素）。
 * jitter 让每一行/列的分隔线各自轻微漂移，从而得到"自定义布局"的不规则网格，
 * 而不是死板的等分线。
 */
export function gridLines(count: number, size: number, jitter: number, rng: Rng): number[] {
  const cuts: number[] = [];
  for (let i = 1; i < count; i++) {
    const base = i / count;
    cuts.push(base + (rng() * 2 - 1) * jitter * (1 / count) * 0.55);
  }
  cuts.sort((a, b) => a - b);
  const out = [0, ...cuts, 1].map((v) => Math.round(v * size));
  for (let i = 1; i < out.length; i++) {
    if (out[i]! <= out[i - 1]!) out[i] = out[i - 1]! + 2;
  }
  return out;
}
