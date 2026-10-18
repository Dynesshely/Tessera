/**
 * 内置示例图：全部用 Canvas 程序化生成，不依赖任何网络资源（离线可用）。
 * 固定随机种子 → 每次打开完全一致。
 */
import { mulberry32, randRange } from './rng';
import type { Rng } from './rng';

export interface SampleDef {
  id: string;
  name: string;
  tag: string;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng) => void;
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, amount = 0.05): void {
  ctx.save();
  const count = Math.floor((w * h) / 2200);
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const a = randRange(rng, 0, amount);
    ctx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  ctx.restore();
}

function vignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength = 0.55): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export const SAMPLES: SampleDef[] = [
  {
    id: 'aurora',
    name: '极光',
    tag: '渐变光带',
    draw(ctx, w, h, rng) {
      const bg = ctx.createLinearGradient(0, 0, w * 0.3, h);
      bg.addColorStop(0, '#050817');
      bg.addColorStop(0.55, '#0b1633');
      bg.addColorStop(1, '#160f2e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 星点
      for (let i = 0; i < 260; i++) {
        const x = rng() * w;
        const y = rng() * h * 0.75;
        const r = randRange(rng, 0.5, 1.8);
        ctx.fillStyle = `rgba(226,240,255,${randRange(rng, 0.15, 0.75)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      const palettes = [
        ['#5eead4', '#22d3ee'],
        ['#a78bfa', '#6366f1'],
        ['#f472b6', '#c084fc'],
        ['#4ade80', '#22d3ee'],
        ['#fcd34d', '#fb7185'],
      ] as const;
      for (let band = 0; band < 7; band++) {
        const [c1, c2] = palettes[band % palettes.length]!;
        const baseY = h * (0.18 + band * 0.1) + randRange(rng, -30, 30);
        const amp = randRange(rng, 40, 130);
        const phase = rng() * Math.PI * 2;
        const thickness = randRange(rng, 26, 90);
        const g = ctx.createLinearGradient(0, baseY - thickness, 0, baseY + thickness);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.35, c1);
        g.addColorStop(0.62, c2);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = randRange(rng, 0.25, 0.5);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 24) {
          const t = x / w;
          const y =
            baseY +
            Math.sin(t * Math.PI * 2.4 + phase) * amp +
            Math.sin(t * Math.PI * 7 + phase * 2) * amp * 0.22;
          ctx.lineTo(x, y);
        }
        for (let x = w; x >= 0; x -= 24) {
          const t = x / w;
          const y =
            baseY +
            thickness * 1.2 +
            Math.sin(t * Math.PI * 2.4 + phase) * amp +
            Math.sin(t * Math.PI * 7 + phase * 2) * amp * 0.22;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 地平线剪影
      ctx.fillStyle = 'rgba(2,4,12,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.82);
      for (let x = 0; x <= w; x += 30) {
        const t = x / w;
        ctx.lineTo(x, h * 0.82 - Math.sin(t * 3.1) * 18 - Math.sin(t * 9.3) * 9);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      grain(ctx, w, h, rng, 0.06);
      vignette(ctx, w, h, 0.5);
    },
  },
  {
    id: 'bauhaus',
    name: '包豪斯',
    tag: '几何构成',
    draw(ctx, w, h, rng) {
      ctx.fillStyle = '#f3ead8';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#e63946', '#1d3557', '#f4a261', '#2a9d8f', '#111827', '#e9c46a'];
      // 大色块
      for (let i = 0; i < 7; i++) {
        const c = colors[Math.floor(rng() * colors.length)]!;
        ctx.fillStyle = c;
        const kind = rng();
        if (kind < 0.4) {
          const x = rng() * w * 0.75;
          const y = rng() * h * 0.75;
          ctx.fillRect(x, y, randRange(rng, 90, 340), randRange(rng, 90, 260));
        } else if (kind < 0.75) {
          ctx.beginPath();
          ctx.arc(rng() * w, rng() * h, randRange(rng, 50, 190), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(rng() * w, rng() * h);
          ctx.lineTo(rng() * w, rng() * h);
          ctx.lineTo(rng() * w, rng() * h);
          ctx.closePath();
          ctx.fill();
        }
      }
      // 细网格
      ctx.strokeStyle = 'rgba(17,24,39,0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 54) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 54) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // 大圆弧
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.68, Math.min(w, h) * 0.34, Math.PI * 0.9, Math.PI * 1.85);
      ctx.stroke();
      grain(ctx, w, h, rng, 0.04);
      vignette(ctx, w, h, 0.28);
    },
  },
  {
    id: 'topo',
    name: '等高线',
    tag: '曲线地形',
    draw(ctx, w, h, rng) {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#fdf6e3');
      bg.addColorStop(1, '#e6d5b8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w * randRange(rng, 0.3, 0.7);
      const cy = h * randRange(rng, 0.3, 0.7);
      const phases = [rng() * 6, rng() * 6, rng() * 6, rng() * 6];
      const rings = 26;
      for (let i = rings; i > 0; i--) {
        const base = (i / rings) * Math.max(w, h) * 0.62;
        const t = i / rings;
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 90) {
          const wob =
            1 +
            0.12 * Math.sin(a * 3 + phases[0]!) +
            0.07 * Math.sin(a * 5 + phases[1]!) +
            0.04 * Math.sin(a * 9 + phases[2]!);
          const r = base * wob;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r * 0.82;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        const hue = 150 + t * 90;
        ctx.fillStyle = `hsl(${hue} ${30 + t * 45}% ${86 - t * 34}%)`;
        ctx.fill();
        ctx.strokeStyle = `hsla(${hue + 20}, 40%, 22%, ${0.35 + t * 0.35})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      grain(ctx, w, h, rng, 0.05);
      vignette(ctx, w, h, 0.34);
    },
  },
  {
    id: 'nebula',
    name: '星云',
    tag: '深空',
    draw(ctx, w, h, rng) {
      ctx.fillStyle = '#04030c';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const clouds = ['#7c3aed', '#2563eb', '#db2777', '#0891b2', '#f59e0b'];
      for (let i = 0; i < 22; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = randRange(rng, 80, 420);
        const c = clouds[Math.floor(rng() * clouds.length)]!;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `${c}${'cc'}`);
        g.addColorStop(0.35, `${c}55`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 900; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = randRange(rng, 0.4, 2.2);
        const a = randRange(rng, 0.2, 0.95);
        ctx.fillStyle = `rgba(235,245,255,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 亮星十字
      for (let i = 0; i < 6; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const len = randRange(rng, 30, 110);
        const g = ctx.createLinearGradient(x - len, y, x + len, y);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - len, y - 1, len * 2, 2);
        ctx.fillRect(x - 1, y - len, 2, len * 2);
      }
      grain(ctx, w, h, rng, 0.05);
    },
  },
  {
    id: 'koi',
    name: '锦鲤',
    tag: '东方纹样',
    draw(ctx, w, h, rng) {
      const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
      bg.addColorStop(0, '#0e1726');
      bg.addColorStop(0.6, '#132a3f');
      bg.addColorStop(1, '#0b1b2a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 水波
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const y0 = rng() * h;
        ctx.strokeStyle = `rgba(125,211,252,${randRange(rng, 0.04, 0.16)})`;
        ctx.lineWidth = randRange(rng, 1, 6);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 20) {
          const t = x / w;
          ctx.lineTo(x, y0 + Math.sin(t * Math.PI * 4 + i) * 26 + Math.sin(t * Math.PI * 11 + i * 2) * 8);
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      // 锦鲤：椭圆身 + 三角尾
      const fish = (fx: number, fy: number, size: number, angle: number, main: string, spot: string) => {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(angle);
        const g = ctx.createLinearGradient(-size, 0, size, 0);
        g.addColorStop(0, main);
        g.addColorStop(1, '#ffffff');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, size, size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.ellipse(-size * 0.25, -size * 0.08, size * 0.32, size * 0.2, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-size * 0.9, 0);
        ctx.lineTo(-size * 1.55, -size * 0.5);
        ctx.lineTo(-size * 1.45, size * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(size * 0.62, -size * 0.1, size * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(size * 0.65, -size * 0.1, size * 0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      fish(w * 0.34, h * 0.4, Math.min(w, h) * 0.17, -0.35, '#f97316', '#7c2d12');
      fish(w * 0.68, h * 0.58, Math.min(w, h) * 0.21, 2.5, '#f43f5e', '#111827');
      fish(w * 0.52, h * 0.78, Math.min(w, h) * 0.13, 0.9, '#fbbf24', '#7f1d1d');
      // 落花
      for (let i = 0; i < 40; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = randRange(rng, 3, 9);
        ctx.fillStyle = `rgba(251,113,133,${randRange(rng, 0.25, 0.7)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.6, rng() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      grain(ctx, w, h, rng, 0.05);
      vignette(ctx, w, h, 0.45);
    },
  },
  {
    id: 'sunset',
    name: '落日',
    tag: '山湖',
    draw(ctx, w, h, rng) {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      sky.addColorStop(0, '#1b1436');
      sky.addColorStop(0.45, '#7c3f6d');
      sky.addColorStop(0.75, '#e06d4f');
      sky.addColorStop(1, '#f7b267');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 太阳
      const sunY = h * 0.62;
      const glow = ctx.createRadialGradient(w * 0.68, sunY, 0, w * 0.68, sunY, h * 0.5);
      glow.addColorStop(0, 'rgba(255,241,196,0.95)');
      glow.addColorStop(0.18, 'rgba(255,206,120,0.6)');
      glow.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff3d0';
      ctx.beginPath();
      ctx.arc(w * 0.68, sunY, Math.min(w, h) * 0.075, 0, Math.PI * 2);
      ctx.fill();

      const ridge = (baseY: number, amp: number, color: string, seed: number) => {
        const r2 = mulberry32(seed);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, baseY);
        for (let x = 0; x <= w; x += 18) {
          const t = x / w;
          const y =
            baseY -
            Math.sin(t * 5.2 + r2() * 0.2) * amp -
            Math.sin(t * 13.7 + 1.3) * amp * 0.35;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      };
      ridge(h * 0.7, h * 0.09, 'rgba(60,32,64,0.85)', 11);
      ridge(h * 0.78, h * 0.07, 'rgba(34,20,44,0.95)', 29);

      // 湖面倒影
      const lake = ctx.createLinearGradient(0, h * 0.82, 0, h);
      lake.addColorStop(0, 'rgba(28,18,40,0.92)');
      lake.addColorStop(1, 'rgba(12,10,26,1)');
      ctx.fillStyle = lake;
      ctx.fillRect(0, h * 0.82, w, h * 0.18);
      for (let i = 0; i < 90; i++) {
        const y = h * (0.83 + rng() * 0.16);
        const x = rng() * w;
        const len = randRange(rng, 12, 90);
        ctx.fillStyle = `rgba(255,208,150,${randRange(rng, 0.04, 0.2)})`;
        ctx.fillRect(x - len / 2, y, len, 1.6);
      }
      // 飞鸟
      ctx.strokeStyle = 'rgba(24,16,32,0.8)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 7; i++) {
        const x = rng() * w * 0.7 + w * 0.08;
        const y = h * (0.18 + rng() * 0.22);
        const s = randRange(rng, 6, 14);
        ctx.beginPath();
        ctx.moveTo(x - s, y);
        ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y - s * 0.1);
        ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y);
        ctx.stroke();
      }
      grain(ctx, w, h, rng, 0.05);
      vignette(ctx, w, h, 0.42);
    },
  },
];

/** 默认 3:2 横构图，贴近常见照片比例 */
export function renderSamplePhoto(id: string, w = 1600, h = 1067): HTMLCanvasElement {
  const def = SAMPLES.find((s) => s.id === id) ?? SAMPLES[0]!;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  def.draw(ctx, w, h, mulberry32(0x7e55e4a ^ id.length * 2654435761));
  return cv;
}

const thumbCache = new Map<string, string>();

/** 小尺寸预览图（data URL），用于示例图选择。 */
export function sampleThumbnail(id: string, w = 176, h = 117): string {
  const key = `${id}:${w}x${h}`;
  const hit = thumbCache.get(key);
  if (hit) return hit;
  const cv = renderSamplePhoto(id, w, h);
  const url = cv.toDataURL('image/webp', 0.8);
  thumbCache.set(key, url);
  return url;
}
