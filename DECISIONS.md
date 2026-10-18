# Tessera 决策记录（DECISIONS）

> 只记录**已定**的事项与其理由；未定的放在最后一节。
> 讨论过程中一旦确定就落到这里，不留在线程上下文里。

## D1 · 项目代号与定位

- **Tessera**（拉丁语：马赛克镶嵌块）。候选里还有 Kintsugi（金缮）、Pieza、Snapfit、Tangram，
  最终选 Tessera：一词即「小块」，语义与拼图完全重合，气质中性不戏谑。
- **代号即最终产品名**，不是临时代号：仓库名、目录名、页面标题、manifest 全部用 Tessera。
- **私有部署，不发布 npm 包**。已实测常见英文名在 npm 上全被占用，但既然不发布，
  包名冲突不构成问题（`package.json` 里 `"private": true`，`name: tessera`）。

## D2 · 落盘与版本控制

- 路径：`~/dsh-workspaces/tools/Tessera`（`tools` 工作区内独立目录）。
- 独立 git 仓库，默认分支 `main`。
- `tools` 工作区本身不是 git 仓库，且已堆放十余个互不相关的项目 —— 因此**不共用仓库**。

## D3 · 技术栈

用户约束：**Vue 3 + Vite + TS + Tailwind（class 写法）**，其余自选。据此定：

| 决策 | 选择 | 理由 |
|---|---|---|
| 构建 | Vite 8（Rolldown）+ `@vitejs/plugin-vue` | 用户指定 Vite |
| 类型 | TypeScript **5.9**（不用 7.x） | TS 7 原生版移除了 `./lib/tsc`，`vue-tsc` 无法工作 |
| 样式 | Tailwind CSS 4 + `@tailwindcss/vite` | 用户指定；v4 的 CSS-first 配置无需 `tailwind.config.js` |
| 渲染 | **Canvas 2D** + 每块预烘焙离屏位图 | DOM/SVG 做凹凸块与像素级命中会很难受；WebGL 对 2D 位图拼块是过度设计 |
| 命中测试 | `Path2D` + `isPointInPath` | 精确，且省掉逐块 alpha 采样 |
| 状态 | 单例模块 + Vue `reactive`/`ref`，**不引入 Pinia** | 单页面单实例，Pinia 是额外负担 |
| 音效 | WebAudio 实时合成 | 不引入音频文件，天然离线 |
| 测试 | 无单测；用 CDP 脚本做端到端验证（见 D8） | 一次性交付优先，且核心几何靠可视化验证更直接 |

## D4 · 端口与进程管理

- **dev = 52750，preview = 52751**，写死在 `vite.config.ts`，`host: 0.0.0.0`，`strictPort: true`。
- 选 52xxx 段是因为本机既有登记（Panorama 52730/52731、Portara 52740+），
  避开 DSH 保留的 13080/13081 与 Caddy 的 18080。
- 已在 DevHub 登记（`id: tessera`，两个 server 命令 + build/typecheck 两个 oneshot），
  启停一律走 `devctl`，不裸起进程。

## D5 · 离线可用

- 用户明确要求「支持断网使用」→ PWA + Workbox 预缓存（`vite-plugin-pwa`，`autoUpdate`）。
- **运行期零网络依赖**：无 CDN、无外部字体、无第三方请求；示例图程序化生成。
- 验证方式：CDP 断开网络 + `Network.setCacheDisabled`（禁 HTTP 缓存）+ 正常重载 →
  页面仍完整渲染（`netProbe` 返回 `NETWORK_FAIL` 证明网络确实断开了）。
- **约束**：Service Worker 需要安全上下文。局域网 IP 走 HTTP 时 **SW 不注册**（页面可玩，无离线/安装）。
  要在局域网设备上真离线，需要 HTTPS（`LocalCA` 可签发，待用户决定是否接）。

## D6 · 中文字体内嵌

- 实测本机只有 8 个字体（DejaVu），**没有任何中文字体**，UI 全变豆腐块。
- 决定：把 **Noto Sans SC 子集**打进产物（`public/fonts/tessera-cjk.woff2`，683 字形 / 148 KB，
  wght 400–700 变量轴，OFL-1.1）。
- 代价与边界：子集只含 UI 文案用到的字形；用户上传的中文文件名等动态文本回退系统字体。
- 不选「系统字体栈」方案：本机证明该假设不成立，且 PWA 要能装到任意设备。

## D7 · 拼图几何与状态模型

- **共享边只生成一次**（绝对世界坐标），邻块反向遍历同一条曲线 → 结构上不可能出现「对齐了却有缝」。
- 凸起轮廓：8 段三次贝塞尔，含颈部收窄与头部外扩（undercut），左半右半严格镜像。
- **位置 = home + 组位移**（组位移是唯一事实来源）：
  吸附 = 对齐位移，拼合 = 合并位移相同的相邻组；无累积误差。
- **几何确定性**：`seed + rows + cols + jitter + tabSize` 固定顺序消费随机数即可复现；
  存档只存参数 + 分组 + 位移，不存几何。打散用另一个种子，避免污染几何随机流。
- 网格不规则度（jitter）用「每条分隔线独立漂移」实现，而不是整体形变 —— 这是「自定义布局」的手感来源。
- 完成度定义为 `(块数 − 组数) / (块数 − 1)`：开局 0%、拼完 100%，比「最大连通块占比」更符合直觉。

## D8 · 验证方式

用零依赖 CDP 脚本（`node:child_process` + 内置 `WebSocket`）驱动 `chrome-headless-shell`：
真实鼠标事件拖拽 → 断言分组与位移，而不是只看截图。已跑通的验收：

| 验收项 | 结果 |
|---|---|
| 页面加载、零控制台异常 | ✅ |
| 4 块拖到正确位置 → 12 组合并为 9 组、最大组 4 块、位移全为 (0,0) | ✅ |
| 48 块（8×6）重建耗时 | 16.3 ms |
| 生产构建：SW 已激活、manifest 就绪、字体已加载、dev 钩子被摇掉 | ✅ |
| 断网 + 禁 HTTP 缓存 + 重载仍完整渲染 | ✅ |
| 凹凸边缘视觉效果（放大截图） | ✅ 颈部/头部/凹口清晰 |

---

## 未定 / 待用户拍板

- **局域网 HTTPS**：是否接 `LocalCA` 签发证书，换取局域网设备上的真离线与安装能力。
- 拼块旋转玩法（增加难度，会显著改交互）。
- 是否要多语言（当前仅中文 UI）。
