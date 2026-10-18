# Tessera · 拼图工坊

浏览器里跑的拼图游戏。上传任意图片或选用内置示例，自定义网格布局，拖动拼块拼合，
全程本地计算、断网可用、可安装成 App。

> 代号即最终产品名：**Tessera**（拉丁语：马赛克里的一小块）。

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 框架 | **Vue 3.5**（`<script setup>`）+ **Vite 8** + **TypeScript 5.9** | Vite 8 走 Rolldown；TS 必须锁 5.x，见下方已知坑 |
| 样式 | **Tailwind CSS 4**（`@tailwindcss/vite`，纯 class 写法） | 无组件库、无外部字体 CDN |
| 渲染 | **Canvas 2D**（每块预烘焙离屏位图） | 凹凸轮廓 + 像素级命中，DOM 方案在这里会很痛苦 |
| 命中测试 | `Path2D` + `ctx.isPointInPath` | 精确到位，不需要读像素 |
| 离线 | **Service Worker**（`vite-plugin-pwa` / Workbox 预缓存）+ 内嵌中文字体子集 | 首屏之后零网络请求 |
| 存储 | **IndexedDB**（原图 Blob + 进度存档）、`localStorage`（设置） | 关页/断网后回来能接着拼 |
| 音效 | WebAudio 实时合成 | 不引入任何音频文件 |

无后端、无构建期网络依赖、无第三方 CDN。运行期唯一的网络请求就是你打开页面的那一次。

---

## 跑起来

```bash
pnpm install
pnpm dev        # 开发服务器：0.0.0.0:52750（HMR）
pnpm build      # 生产构建（vue-tsc 类型检查 + vite build）
pnpm preview    # 预览构建产物：0.0.0.0:52751（PWA / 离线在此模式生效）
pnpm typecheck  # 只做类型检查
```

端口**写死在 `vite.config.ts`**（`strictPort: true`，不会漂移）：
`dev = 52750`、`preview = 52751`，均监听 `0.0.0.0`。

本项目已在 DevHub 登记（`id: tessera`），启停请走：

```bash
~/.devhub/devctl start tessera dev --wait-ready
~/.devhub/devctl start tessera preview --wait-ready
~/.devhub/devctl stop  tessera dev
```

---

## 玩法

- **拖动拼块** → 拖到正确的相对位置会**自动吸附并咬合**；离底板正确位置足够近会归位，并且相邻的已拼组会自动连通。
- **空白处拖动** 平移画布；**滚轮 / 双指** 缩放；**双击** 复位视图。
- 快捷键：`空格` 按住偷看完整图 · `F` 适应窗口 · `R` 重新打散 · `+ / -` 缩放 · `Esc` 关面板。
- 顶部右侧：换图 / 网格布局 / 打散 / 一键拼好 / 全屏 / 设置。左下角缩放控件，底部是完成度进度条。
- **自定义网格布局**：列 2–20、行 2–16，另有「网格不规则度」（每行每列的分隔线可自由漂移，不是死板等分）、
  「凸起大小」、「吸附强度」，以及 5 档快捷难度（6 → 108 块）。

## 功能清单

- 上传本地图片（按钮或**直接拖进窗口**）、5 张程序化内置示例图（离线生成，零资源）
- 经典凹凸拼块：颈部收窄 + 头部外扩的真实 undercut 轮廓
- 拼块成组：咬合后的块作为整体拖动，组间自动合并（12 块拼图实测 12 → 1 组）
- 底板虚影 / 分块参考线 / 悬停显示该块的目标位置 / 一键拼好（演示用）
- 计时、步数、完成度、连通组数；完成有提示音与结算面板
- 进度自动存档（IndexedDB），刷新或断网重进可续拼
- PWA：可安装、离线可用（Swift/Chrome/Edge 地址栏「安装」）

## 架构

```
src/
├── core/
│   ├── geometry.ts   凹凸边曲线（8 段三次贝塞尔）、反向遍历、包围盒、网格线抖动
│   ├── puzzle.ts     拼图状态机：切块/烘焙位图、成组、吸附、胜负、序列化
│   ├── render.ts     画布渲染：背景 → 底板/虚影/参考线 → 拼块 → 高亮
│   ├── samples.ts    程序化示例图 + 缩略图
│   ├── store.ts      应用状态：设置、计时、存档、恢复（单例）
│   ├── db.ts         IndexedDB 极简封装
│   ├── sfx.ts        WebAudio 合成音效
│   └── rng.ts        可复现 PRNG（mulberry32）
└── components/
    ├── BoardCanvas.vue   画布交互：拾取/拖动/吸附/平移/缩放/悬停
    ├── TopBar.vue        品牌、进度环、统计、操作按钮
    ├── SettingsPanel.vue 图片 / 网格布局 / 设置
    └── WinOverlay.vue    完成结算
```

### 两个关键设计

**1. 共享边只生成一次（绝对世界坐标）。**
相邻两块的公共边是同一条物理曲线，右块按相反方向遍历即可得到互补的凹口 ——
所以不可能出现「看着对齐却有缝」。凸起方向用外法线定义：边界顺时针遍历时
`N = (uy, -ux)` 恒为外法线，`amp > 0` 即向外凸。

**2. 位置用「组位移」表示，而不是每块各自存坐标。**
每块有唯一正确位置 `home`，实际位置 = `home + 所属组位移`。
于是「完全吻合 ⇔ 位移相同」：吸附 = 把拖动组的位移写成邻居组的位移；
拼合 = 位移相同的相邻组合并。没有累积误差，也不会漂移，
几百块拼完依然严丝合缝。

几何由 `seed + 行列 + 抖动 + 凸起` 完全决定（固定顺序消费随机数），
所以存档只需要存参数和分组，重新打开就能复现同一套块形。

---

## 已知坑与注意事项

- **TypeScript 必须锁 5.x**：`typescript@7`（原生版）移除了 `./lib/tsc` 导出，`vue-tsc` 直接崩，
  已在 `package.json` 固定 `^5.9.0`。
- **`workbox-window` 要显式安装**：Vite 8 / Rolldown 下 `virtual:pwa-register` 会解析失败。
- **局域网 HTTP 下 Service Worker 不生效**：SW 需要安全上下文。
  `http://127.0.0.1:52751` 与 `http://localhost:52751` 可用；
  但 `http://<局域网IP>:52751` 是**非安全上下文**，浏览器会拒绝注册 SW（页面照常能玩，
  只是没有离线缓存与安装能力）。要在局域网设备上真离线，需要 HTTPS
  （本工作区有 `LocalCA` 可签发证书，需要时再接）。
- **离线的确切含义**：应用本身零运行时网络依赖，PWA 由 Workbox 预缓存全部资源；
  实测「网络断开 + 禁用 HTTP 缓存 + 重载」仍能完整渲染。
- **中文内嵌字体**：`public/fonts/tessera-cjk.woff2` 是 Noto Sans SC 的**子集**
  （683 字形 / 148 KB，OFL-1.1，见 `public/fonts/OFL.txt`）。
  改为它是因为本机只有 8 个字体、**一个中文字体都没有**，UI 会整片变成豆腐块。
  子集只覆盖 UI 文案用到的字符；用户上传的中文文件名等**动态文本**会回退到系统字体。
  需要扩充字形时重新生成：

  ```bash
  python3 -m venv /tmp/fv && /tmp/fv/bin/pip install fonttools brotli
  # 1) 抽取源码里出现过的字符 -> /tmp/tessera-text.txt
  # 2) 下载 NotoSansSC[wght].ttf，实例化到 400:700，再按字符集子集化
  /tmp/fv/bin/fonttools varLib.instancer NotoSansSC.ttf wght=400:700 -o /tmp/inst.ttf
  /tmp/fv/bin/pyftsubset /tmp/inst.ttf --text-file=/tmp/tessera-text.txt \
      --output-file=public/fonts/tessera-cjk.woff2 --flavor=woff2 --no-hinting --desubroutinize
  ```

## 还可以做的

- 拼块旋转 / 旋转模式难度
- 局域网 HTTPS（LocalCA）+ 真·离线安装
- 自定义图片裁切框、拼图分享（导出进度/种子链接）
- 触屏长按查看、双指旋转画布
