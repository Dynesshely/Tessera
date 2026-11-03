# Tessera · 多图拼接

把**多张图片**按预置网格或自定义网格拼成**一张图**的在线工具。全部在浏览器里算，
图片不上传、断网可用、可安装成 App。

> 代号即产品名：**Tessera**（拉丁语：马赛克里的一小块 —— 正好是"把小图拼成大图"）。
> 本仓库早期版本做的是一个拼图*游戏*，已按需求推倒重做，见 [DECISIONS.md](DECISIONS.md) D0。

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 框架 | **Vue 3.5**（`<script setup>`）+ **Vite 8** + **TypeScript 5.9** | Vite 8 走 Rolldown；TS 必须锁 5.x（见已知坑） |
| 样式 | **Tailwind CSS 4**（`@tailwindcss/vite`，纯 class 写法） | 无组件库、无外部字体 CDN |
| 渲染 | **Canvas 2D** | 预览与导出**同一个绘制函数**，只差一层缩放 |
| 离线 | **Service Worker**（`vite-plugin-pwa` / Workbox 预缓存）+ 内嵌中文字体子集 | 首屏之后零网络请求 |
| 存储 | **IndexedDB**（原图 Blob + 工程状态）、`localStorage` | 刷新 / 断网回来接着做 |
| 导出 | `canvas.toBlob` + `navigator.clipboard.write` | PNG / JPG，下载或直接复制 |

无后端、无构建期网络依赖、无第三方 CDN。

---

## 跑起来

```bash
pnpm install
pnpm dev        # 开发服务器：0.0.0.0:52750（HMR）
pnpm build      # 生产构建（类型检查 + 构建）
pnpm preview    # 预览构建产物：0.0.0.0:52751（PWA / 离线在此模式生效）
pnpm typecheck  # 只做类型检查
```

端口**写死在 `vite.config.ts`**（`strictPort: true`）：`dev = 52750`、`preview = 52751`。

### 服务托管（2026-11-03 起的新规则）

DevHub 现在**只做端口登记，不管进程**；长驻开发服务器一律由 **systemd 用户服务**维护。
`devctl` 的 `start/stop/restart/status` 已全部移除。

```bash
# 端口登记（已登记：52750 dev / 52751 preview）
~/.devhub/devctl check 52750

# unit 由 devctl 生成，不要手抄
~/.devhub/devctl unit render 52750 > ~/.config/systemd/user/devhub-tessera-dev.service
systemctl --user daemon-reload
systemctl --user enable --now devhub-tessera-dev.service

# 查看 / 日志
systemctl --user status devhub-tessera-dev.service
journalctl --user -u devhub-tessera-dev.service -f

# 停止 / 重启：只有用户在当前会话明确要求时才做
systemctl --user restart devhub-tessera-dev.service
```

当前**只托管 `devhub-tessera-dev.service`（52750）**。

- `preview`（52751）的端口仍在 `ports.json` 中**预留**，但按当前决定**不建 unit、不启服务**。
  预留是为了防止别的项目把这个端口占掉。
- 因此日常访问一律用 `dev` 链接。注意：`dev` 下**没有** Service Worker，
  PWA 安装与断网能力不生效（`main.ts` 里 SW 注册被 `import.meta.env.PROD` 包着）。
- 确实需要验收 PWA / 离线时，临时按上面的流程生成并启动
  `devhub-tessera-preview.service`（需先 `pnpm build`），用完按用户指令停掉即可。

---

## 怎么用

1. **加图**：右上「添加图片」多选，或直接把图片（一张或多张）**拖进窗口**；也可以用内置示例图。
   添加后会自动铺满当前格子。
2. **选布局**：右侧「布局」页签里有 17 个预置模板（单图 / 田字 / 九宫格 / 左大右二 / 中格突出 …），
   或自定义等分网格（行列直接填数字，单轴 1–200、总计 ≤ 10000 格）。
3. **选比例**：屏幕（1:1、4:3、16:9 …）、照片（3:2、4:5、5:7 …）、打印（A4、6 寸、7 寸、8 寸），
   或直接填自定义比例。
4. **调画面**：点击某一格 → 拖动画面移动取景、滚轮缩放、双击复位；
   底部工具条可「铺满 / 完整 / 换一张 / 复位 / 清空」。
   从左侧点选一张图再点格子即可放入或**互换**；也可以把左侧图片直接**拖进**格子。
   选中格子后方向键微调取景（`Shift` 更精细）。
5. **调样式**：「样式」页签里有格子间距、圆角、四边留白（可联动或分别设）、背景色（含透明）、背景图、水印。
6. **导出**：「导出」页签选**分辨率**（原图 / 指定宽度）与画质 → 下载，或直接复制到剪贴板。

   - **原图**：以**等效最高分辨率的那张图**为基准定整张画布的分辨率 —— 让它在自己的格子里正好 1:1；
     分辨率不够的图片按各自比例**拉伸覆盖**自己的格子。面板会显示基准图与最终像素。
   - **指定宽度**：手动 480–4000 px。
   - 原图模式的安全上限：宽 ≤ 8000 px 且总像素 ≤ 4000 万（挡 OOM）；被截断时面板会提示理想尺寸。

## 功能清单

- 多图添加（按钮 / 拖入 / 一次多选）；6 张程序化示例图（离线生成，零资源文件）
- 17 个预置布局模板（含跨格）+ 自定义等分网格（行列任意填，单轴 1–200、总计 ≤ 10000 格）；
  模板缩略图由**真实布局算法**渲染，所见即所得
- 性能参考：100×100（10000 格）导出一张 1600×1200 实测 **83 ms**
- 画布比例：屏幕 / 照片 / 打印三组预设 + 自定义
- 每格独立取景：平移、缩放（1–4×）、铺满/完整、复位、循环换图、清空
- 点选放置与拖拽放置；两格互换；随机填充；清空格子；重置
- 样式：间距、圆角、四边留白、背景色（含透明背景，PNG 保留 alpha）、背景图、文字水印（字号/透明度/角度/疏密/颜色）
- 导出：无损 PNG / 高清 JPG / 标准 JPG；分辨率可选**原图**（按最高分辨率图片定基准）或指定宽度 480–4000；
  可自定义文件名前缀；支持下载与复制剪贴板
- 工程自动存档（IndexedDB：状态 + 原图 + 图片名），刷新或断网后继续
- PWA：可安装、断网可用

## 架构

```
src/
├── core/
│   ├── layout.ts    布局模板（含跨格）、格子矩形计算、比例预设
│   ├── compose.ts   合成与导出：取景变换 + 绘制 + 水印 + 编码下载
│   ├── images.ts    图片解码（含 EXIF 方向）、缩略图
│   ├── samples.ts   程序化示例图
│   ├── store.ts     应用状态：图片池、格子、样式、存档、导出
│   ├── db.ts        IndexedDB 极简封装
│   └── rng.ts       可复现 PRNG（示例图用）
└── components/
    ├── StageCanvas.vue   预览舞台：适应窗口、命中、拖拽取景、滚轮缩放、图片拖入
    ├── SourceStrip.vue   图片池（左侧）：缩略图、用量角标、拖出、示例图
    ├── CellToolbar.vue   选中格工具条：缩放/铺满/换一张/复位/清空
    ├── LayoutPanel.vue   布局模板、自定义网格、画布比例
    ├── StylePanel.vue    间距/圆角/留白/背景/水印
    ├── ExportPanel.vue   输出尺寸、画质、文件名、下载与复制
    ├── TopBar.vue        品牌、状态、添加/示例/随机/清空/重置/导出
    └── App.vue           组装 + 全局拖放 + 键盘
```

### 三个关键设计

**1. 预览与导出同源。**
`drawComposition()` 是唯一的绘制实现；预览只是额外套一层"适应窗口"的缩放，并多画选中框与空格占位。
所以屏幕上看到的就是导出的结果，不存在"导出后不一样"。

**2. 取景用归一化参数存。**
每格存 `panX / panY`（归一化到 `[-1,1]` 的可平移范围）+ `zoom` + `fit`，
而不是存像素偏移。这样换布局、换画布比例、换格子尺寸后，取景比例依然成立，
不会因为格子变大就"露白边"。

**3. 布局只有一套真相。**
`computeRects(模板, 画布, 留白, 间距)` 同时供：正式渲染、模板缩略图、命中测试、交互数学使用。
模板缩略图因此永远不会和真实布局不一致。

---

## 已知坑与注意事项

- **TypeScript 必须锁 5.x**：`typescript@7`（原生版）移除了 `./lib/tsc` 导出，`vue-tsc` 直接崩。
- **`workbox-window` 要显式安装**：Vite 8 / Rolldown 下 `virtual:pwa-register` 会解析失败。
- **局域网 HTTP 下 Service Worker 不生效**：SW 需要安全上下文。
  `http://127.0.0.1:52751` / `http://localhost:52751` 可用，局域网 IP 走 HTTP 时不可用
  （页面照常能玩，但没有离线缓存与安装能力；剪贴板复制也需要 HTTPS/localhost）。
  要在局域网设备上真离线，需要 HTTPS（本工作区有 `LocalCA`，需要时再接）。
- **中文字体是内嵌子集**：`public/fonts/tessera-cjk.woff2` 是 Noto Sans SC 按 **UI 文案用到的字形**
  做的子集（586 字形 / 122 KB，OFL-1.1，见 `public/fonts/OFL.txt`）。
  原因：本机只有 8 个字体、**一个中文字体都没有**，不内嵌会整片变豆腐块。
  ⚠️ **子集缺字时是"整字消失"而不是豆腐块**（Noto 的 `.notdef` 是空字形），所以
  **改完中文文案后必须重新生成子集**，否则新出现的字会直接看不见：

  ```bash
  python3 -m venv /tmp/fv && /tmp/fv/bin/pip install fonttools brotli
  python3 - <<'PY'   # 1) 抽取源码里出现过的字符
  import pathlib
  chars=set()
  for p in pathlib.Path('src').rglob('*'):
      if p.suffix in ('.ts','.vue'): chars |= set(p.read_text(encoding='utf-8'))
  chars |= set(pathlib.Path('index.html').read_text(encoding='utf-8'))
  pathlib.Path('/tmp/tessera-text.txt').write_text(''.join(sorted(c for c in chars if c.isprintable() and not c.isspace())), encoding='utf-8')
  PY
  # 2) 下载 NotoSansSC[wght].ttf → 实例化到 400:700 → 按字符集子集化
  /tmp/fv/bin/fonttools varLib.instancer NotoSansSC.ttf wght=400:700 -o /tmp/inst.ttf
  /tmp/fv/bin/pyftsubset /tmp/inst.ttf --text-file=/tmp/tessera-text.txt \
      --output-file=public/fonts/tessera-cjk.woff2 --flavor=woff2 --no-hinting --desubroutinize
  ```

  用户上传图片的**文件名**这类动态文本不在子集里，会回退到系统字体（常规设备都有中文字体）。
- **透明背景 + JPG**：JPG 没有 alpha 通道，导出时会自动铺白底（面板里有提示）；要透明请选 PNG。

## 还可以做的

- 文字 / 箭头 / 方框 / 圆圈等标注元素（参考站里有，本版未做）
- 长图拼接（多图纵向无缝拼接）—— 参考站是另一个工具
- 拖拽调整相邻格子的相对大小（目前轨道等分）
- 局域网 HTTPS（LocalCA）+ 真·离线安装
- 作品分享（导出参数链接 / 模板码）
