/**
 * 拼图状态机：块的几何、成组、吸附、胜负与存档。
 *
 * 位置模型：每块有唯一正确的 `home`（bbox 左上角的世界坐标），它的实际位置由所属
 * 组 `group.dx/dy` 决定。**完全吻合 ⇔ 位移相同**，所以"吸附"就是把拖动组的位移
 * 直接写成邻居组的位移，"拼合"就是位移相同的相邻组合并——没有累积误差，也没有
 * 浮点数漂移。组内所有块因此天然保持相对位置。
 */
import {
  PIECE_PAD,
  appendCurve,
  buildEdge,
  curvePoints,
  gridLines,
  reverseCurve,
  unionBox,
  type Box,
  type EdgeCurve,
  type Pt,
} from './geometry';
import { mulberry32, type Rng } from './rng';

export interface PuzzleConfig {
  rows: number;
  cols: number;
  /** 网格线抖动（0 = 等分网格，0.35 ≈ 明显不规则） */
  jitter: number;
  seed: number;
  /** 凸起高度 / 较短单元格边长 */
  tabSize: number;
}

export interface Piece {
  id: number;
  row: number;
  col: number;
  /** 正确位置（世界坐标，bbox 左上角） */
  home: Pt;
  bbox: Box;
  path: Path2D;
  bitmap: HTMLCanvasElement;
  group: number;
  /** [上, 右, 下, 左]，-1 表示没有邻居 */
  neighbors: [number, number, number, number];
}

export interface Group {
  id: number;
  dx: number;
  dy: number;
  members: number[];
}

export interface PuzzleSnapshot {
  config: PuzzleConfig;
  order: number[];
  groups: { dx: number; dy: number; members: number[] }[];
}

export interface SnapOutcome {
  snapped: boolean;
  kind: 'board' | 'neighbor' | null;
  merged: number;
}

const EPS = 0.75;

export class Puzzle {
  readonly config: PuzzleConfig;
  readonly width: number;
  readonly height: number;
  readonly source: HTMLCanvasElement;
  /** 网格线（像素坐标，含抖动后的实际位置），用于绘制分块参考线 */
  readonly xs: number[];
  readonly ys: number[];
  readonly pieces: Piece[] = [];
  readonly groups = new Map<number, Group>();
  /** 绘制顺序（末尾在最上层） */
  order: number[] = [];
  private nextGroupId = 1;
  private hitCtx: CanvasRenderingContext2D | null = null;

  constructor(source: HTMLCanvasElement, config: PuzzleConfig) {
    this.source = source;
    this.config = { ...config };
    this.width = source.width;
    this.height = source.height;

    // —— 随机数消费顺序必须固定：先 X 轴线、再 Y 轴线、再竖边、再横边。
    // 存档只保存 config，重新打开时按同一顺序复现同一套几何。
    const rng = mulberry32(config.seed);
    const xs = gridLines(config.cols, this.width, config.jitter, rng);
    const ys = gridLines(config.rows, this.height, config.jitter, rng);
    this.xs = xs;
    this.ys = ys;
    const cellW = this.width / config.cols;
    const cellH = this.height / config.rows;
    const tabH = config.tabSize * Math.min(cellW, cellH);

    const vEdges: EdgeCurve[][] = [];
    for (let c = 0; c <= config.cols; c++) {
      const col: EdgeCurve[] = [];
      for (let r = 0; r < config.rows; r++) {
        const a: Pt = { x: xs[c]!, y: ys[r]! };
        const b: Pt = { x: xs[c]!, y: ys[r + 1]! };
        const internal = c > 0 && c < config.cols;
        col.push(buildEdge(a, b, internal ? (rng() < 0.5 ? -tabH : tabH) : 0));
      }
      vEdges.push(col);
    }
    const hEdges: EdgeCurve[][] = [];
    for (let r = 0; r <= config.rows; r++) {
      const row: EdgeCurve[] = [];
      for (let c = 0; c < config.cols; c++) {
        const a: Pt = { x: xs[c]!, y: ys[r]! };
        const b: Pt = { x: xs[c + 1]!, y: ys[r]! };
        const internal = r > 0 && r < config.rows;
        row.push(buildEdge(a, b, internal ? (rng() < 0.5 ? -tabH : tabH) : 0));
      }
      hEdges.push(row);
    }

    for (let r = 0; r < config.rows; r++) {
      for (let c = 0; c < config.cols; c++) {
        // 顺时针：上 → 右 → 下（反向）→ 左（反向）。
        // 公共边与邻居共用同一条物理曲线，反向遍历即互补凹口。
        const top = hEdges[r]![c]!;
        const right = vEdges[c + 1]![r]!;
        const bottom = reverseCurve(hEdges[r + 1]![c]!);
        const left = reverseCurve(vEdges[c]![r]!);

        const path = new Path2D();
        appendCurve(path, top, true);
        appendCurve(path, right, false);
        appendCurve(path, bottom, false);
        appendCurve(path, left, false);
        path.closePath();

        const pts = [
          ...curvePoints(top),
          ...curvePoints(right),
          ...curvePoints(bottom),
          ...curvePoints(left),
        ];
        const bbox = unionBox(pts);
        const id = r * config.cols + c;
        this.pieces.push({
          id,
          row: r,
          col: c,
          home: { x: bbox.x, y: bbox.y },
          bbox,
          path,
          bitmap: renderPieceBitmap(source, path, bbox, this.width, this.height),
          group: 0,
          neighbors: [
            r > 0 ? id - config.cols : -1,
            c < config.cols - 1 ? id + 1 : -1,
            r < config.rows - 1 ? id + config.cols : -1,
            c > 0 ? id - 1 : -1,
          ],
        });
      }
    }
  }

  piecePosition(piece: Piece): Pt {
    const g = this.groups.get(piece.group);
    return { x: piece.home.x + (g?.dx ?? 0), y: piece.home.y + (g?.dy ?? 0) };
  }

  groupDelta(gid: number): Pt {
    const g = this.groups.get(gid);
    return { x: g?.dx ?? 0, y: g?.dy ?? 0 };
  }

  get groupCount(): number {
    return this.groups.size;
  }

  get solved(): boolean {
    return this.groups.size === 1;
  }

  /** 完成度：0 = 全部散开，1 = 全部连通（比"最大连通块占比"更符合直觉） */
  get progress(): number {
    const total = this.pieces.length;
    if (total <= 1) return this.solved ? 1 : 0;
    const connected = total - this.groups.size;
    return Math.max(0, Math.min(1, connected / (total - 1)));
  }

  /** 打散：每块独立成组，随机散布在底板周围。 */
  scatter(seed: number): void {
    const rng = mulberry32(seed);
    this.groups.clear();
    this.nextGroupId = 1;
    const margin = 0.42 * Math.max(this.width, this.height);
    const area: Box = {
      x: -margin,
      y: -margin,
      w: this.width + margin * 2,
      h: this.height + margin * 2,
    };
    const avgW = this.width / this.config.cols;
    const avgH = this.height / this.config.rows;
    const placedCenters: Pt[] = [];
    let spacing = 0.34 * Math.min(avgW, avgH);

    for (const p of this.pieces) {
      let best: Pt | null = null;
      let bestScore = -Infinity;
      const tries = 18;
      for (let i = 0; i < tries; i++) {
        const x = area.x + rng() * Math.max(1, area.w - p.bbox.w);
        const y = area.y + rng() * Math.max(1, area.h - p.bbox.h);
        const cx = x + p.bbox.w / 2;
        const cy = y + p.bbox.h / 2;
        let minDist = Infinity;
        for (const q of placedCenters) minDist = Math.min(minDist, Math.hypot(q.x - cx, q.y - cy));
        // 尽量别压住底板：与底板重叠越多，得分越低
        const overlap = Math.max(
          0,
          Math.min(x + p.bbox.w, this.width) - Math.max(x, 0),
        ) * Math.max(0, Math.min(y + p.bbox.h, this.height) - Math.max(y, 0));
        const score = Math.min(minDist, spacing * 3) - Math.sqrt(overlap) * 1.7;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
      const pos = best ?? { x: area.x, y: area.y };
      placedCenters.push({ x: pos.x + p.bbox.w / 2, y: pos.y + p.bbox.h / 2 });
      const gid = this.nextGroupId++;
      this.groups.set(gid, { id: gid, dx: pos.x - p.bbox.x, dy: pos.y - p.bbox.y, members: [p.id] });
      p.group = gid;
      if (placedCenters.length > this.pieces.length * 0.25) spacing *= 0.985;
    }
    this.order = this.pieces.map((p) => p.id);
  }

  /** 命中测试：从最上层往下找，矩形粗筛 + Path2D 精确判定。 */
  hitTest(x: number, y: number): Piece | null {
    for (let i = this.order.length - 1; i >= 0; i--) {
      const p = this.pieces[this.order[i]!]!;
      const g = this.groups.get(p.group);
      const dx = g?.dx ?? 0;
      const dy = g?.dy ?? 0;
      if (
        x < p.bbox.x + dx ||
        y < p.bbox.y + dy ||
        x > p.bbox.x + p.bbox.w + dx ||
        y > p.bbox.y + p.bbox.h + dy
      ) {
        continue;
      }
      if (!this.hitCtx) {
        const cv = document.createElement('canvas');
        cv.width = 1;
        cv.height = 1;
        this.hitCtx = cv.getContext('2d');
      }
      if (this.hitCtx?.isPointInPath(p.path, x - dx, y - dy)) return p;
    }
    return null;
  }

  /** 把某组提到最上层 */
  bringToFront(gid: number): void {
    const members = new Set(this.groups.get(gid)?.members ?? []);
    if (!members.size) return;
    this.order = [...this.order.filter((id) => !members.has(id)), ...this.order.filter((id) => members.has(id))];
  }

  /** 拖动：设置位移并尝试吸附，返回本次是否发生吸附（用于音效/动画）。 */
  dragGroupTo(gid: number, dx: number, dy: number, snapDist: number, boardSnap: boolean): SnapOutcome {
    const g = this.groups.get(gid);
    if (!g) return { snapped: false, kind: null, merged: 0 };
    g.dx = dx;
    g.dy = dy;

    // ① 离底板正确位置足够近 → 直接归位（"咔哒"落位）
    if (boardSnap && Math.hypot(dx, dy) < snapDist * 0.7) {
      g.dx = 0;
      g.dy = 0;
      const merged = this.absorb(gid);
      return { snapped: true, kind: 'board', merged };
    }

    // ② 否则找最近的相邻组，把位移对齐过去
    let best: { dist: number; dx: number; dy: number } | null = null;
    for (const pid of g.members) {
      const p = this.pieces[pid]!;
      for (const nid of p.neighbors) {
        if (nid < 0) continue;
        const np = this.pieces[nid]!;
        if (np.group === gid) continue;
        const ng = this.groups.get(np.group);
        if (!ng) continue;
        const dist = Math.hypot(g.dx - ng.dx, g.dy - ng.dy);
        if (dist < snapDist && (!best || dist < best.dist)) {
          best = { dist, dx: ng.dx, dy: ng.dy };
        }
      }
    }
    if (best) {
      g.dx = best.dx;
      g.dy = best.dy;
      const merged = this.absorb(gid);
      return { snapped: true, kind: 'neighbor', merged };
    }
    return { snapped: false, kind: null, merged: 0 };
  }

  /**
   * 合并"位移一致"的相邻组（含传递合并）。
   * 吸附只是把位移写成一致，真正的拼合由这一步完成——因此不会出现"看着对齐了
   * 却没有连上"或"连上了但有缝"。
   */
  private absorb(gid: number): number {
    let mergedCount = 0;
    let changed = true;
    while (changed) {
      changed = false;
      const cur = this.groups.get(gid);
      if (!cur) break;
      for (const pid of [...cur.members]) {
        const p = this.pieces[pid]!;
        for (const nid of p.neighbors) {
          if (nid < 0) continue;
          const np = this.pieces[nid]!;
          if (np.group === cur.id) continue;
          const ng = this.groups.get(np.group);
          if (!ng) continue;
          if (Math.hypot(ng.dx - cur.dx, ng.dy - cur.dy) < EPS) {
            for (const m of ng.members) {
              this.pieces[m]!.group = cur.id;
              cur.members.push(m);
            }
            this.groups.delete(ng.id);
            mergedCount += ng.members.length;
            changed = true;
          }
        }
      }
    }
    return mergedCount;
  }

  /** 一键拼好（用于演示） */
  autoSolve(): void {
    const gid = this.nextGroupId++;
    const members = this.pieces.map((p) => p.id);
    this.groups.clear();
    this.groups.set(gid, { id: gid, dx: 0, dy: 0, members });
    for (const p of this.pieces) p.group = gid;
    this.order = [...members];
  }

  serialize(): PuzzleSnapshot {
    return {
      config: { ...this.config },
      order: [...this.order],
      groups: [...this.groups.values()].map((g) => ({
        dx: g.dx,
        dy: g.dy,
        members: [...g.members],
      })),
    };
  }

  /**
   * 复现存档：几何由 config 决定（确定性），这里只恢复分组与位移。
   * 若 config 与当前几何不一致（例如参数被改过），交由调用方重建。
   */
  static restore(source: HTMLCanvasElement, snap: PuzzleSnapshot): Puzzle {
    const puzzle = new Puzzle(source, snap.config);
    puzzle.groups.clear();
    puzzle.nextGroupId = 1;
    for (const g of snap.groups) {
      const members = g.members.filter((id) => id >= 0 && id < puzzle.pieces.length);
      if (!members.length) continue;
      const gid = puzzle.nextGroupId++;
      puzzle.groups.set(gid, { id: gid, dx: g.dx, dy: g.dy, members });
      for (const m of members) puzzle.pieces[m]!.group = gid;
    }
    // 补齐可能缺失的块，避免出现"没有组"的孤儿
    for (const p of puzzle.pieces) {
      if (!puzzle.groups.has(p.group)) {
        const gid = puzzle.nextGroupId++;
        puzzle.groups.set(gid, { id: gid, dx: 0, dy: 0, members: [p.id] });
        p.group = gid;
      } else {
        const g = puzzle.groups.get(p.group)!;
        if (!g.members.includes(p.id)) g.members.push(p.id);
      }
    }
    const valid = snap.order?.filter((id) => id >= 0 && id < puzzle.pieces.length) ?? [];
    puzzle.order = valid.length === puzzle.pieces.length ? valid : puzzle.pieces.map((p) => p.id);
    return puzzle;
  }

  /** 相机取景范围：底板 + 四周留白，保证打散的块都在视野内。 */
  viewBounds(pad = 0.3): Box {
    const m = pad * Math.max(this.width, this.height);
    return { x: -m, y: -m, w: this.width + m * 2, h: this.height + m * 2 };
  }
}

/**
 * 把一块从原图上"切"下来，烘成独立位图：
 * 投影 → 图像（只取 bbox 区域）→ 内圈高光 → 深色描边。
 * 预先烘焙让主循环只剩一次 drawImage，几百块也能满帧。
 */
function renderPieceBitmap(
  source: HTMLCanvasElement,
  path: Path2D,
  bbox: Box,
  srcW: number,
  srcH: number,
): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(bbox.w + PIECE_PAD * 2));
  cv.height = Math.max(1, Math.ceil(bbox.h + PIECE_PAD * 2));
  const ctx = cv.getContext('2d')!;
  ctx.translate(PIECE_PAD - bbox.x, PIECE_PAD - bbox.y);

  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 18, 0.6)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#0b1020';
  ctx.fill(path);
  ctx.restore();

  ctx.save();
  ctx.clip(path);
  const sx = Math.max(0, Math.floor(bbox.x));
  const sy = Math.max(0, Math.floor(bbox.y));
  const sw = Math.min(srcW - sx, Math.ceil(bbox.w) + 2);
  const sh = Math.min(srcH - sy, Math.ceil(bbox.h) + 2);
  if (sw > 0 && sh > 0) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, sx, sy, sw, sh, sx, sy, sw, sh);
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.17)';
  ctx.lineWidth = 7;
  ctx.stroke(path);
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke(path);
  ctx.restore();
  return cv;
}

/** 把任意图片（含超大图）收敛到可控的工作尺寸。 */
export function toWorkingCanvas(source: CanvasImageSource, w: number, h: number, maxSide = 2200): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * scale));
  cv.height = Math.max(1, Math.round(h * scale));
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, cv.width, cv.height);
  return cv;
}

export type { Rng };
