# Tessera · 项目约定（给 AI 协作者）

面向在本仓库里干活的 agent。全局规则见 `~/.dsh/AGENTS.md`，这里只写本项目专属的。

## 这是什么

浏览器拼图游戏，纯前端、无后端、私有部署（不发布 npm 包）。产品名就是 **Tessera**，
不要改叫别名或"拼图项目"。

## 先读

- `DECISIONS.md` —— 已定的技术决策与**为什么**（改架构前必须读，别推翻重来）
- `README.md` —— 功能、命令、已知坑

## 硬约束

1. **端口不许漂移**：`vite.config.ts` 里 `dev = 52750` / `preview = 52751`，
   `host: '0.0.0.0'`、`strictPort: true`。改端口要同时改 DevHub 登记。
2. **启停一律走 devctl**：项目已登记为 `tessera`。
   `~/.devhub/devctl start tessera dev --wait-ready` / `stop tessera dev`。
   禁止 `pkill` / `killall` / 裸 `pnpm dev &`。
3. **运行期不许有任何外部请求**：不加 CDN、不加远程字体、不加第三方接口。
   离线可用是这个项目的硬需求，靠 Service Worker 预缓存 + 零外部依赖共同保证。
   新增静态资源请放进 `public/` 或 `src/assets/`，并确认 workbox 的 glob 会带上它。
4. **不引入 UI 组件库**：Tailwind class 直接写。图标用内联 SVG。
5. **TypeScript 锁 5.x**：`typescript@7` 会让 `vue-tsc` 崩溃（缺 `./lib/tsc` 导出）。
6. **中文 UI 文案**：新增/修改文案后，如果引入了**子集字体里没有的字**，
   UI 会在无系统中文环境的机器上显示豆腐块。要么复用已有字，要么按 README
   「中文内嵌字体」一节重新生成子集。

## 改代码时注意

- **几何/状态模型不要随手改**：`geometry.ts` 的共享边约定与 `puzzle.ts` 的
  「home + 组位移」模型是整套玩法的地基，改之前先读 `DECISIONS.md` D7。
- **随机数消费顺序是契约**：`Puzzle` 构造函数里必须先 X 轴线、再 Y 轴线、再竖边、再横边。
  改动顺序会让所有旧存档的几何对不上。
- **打散用独立种子**：`scatter(seed)` 的种子不能与几何种子共用随机流。
- **位图烘焙**：每块在 `renderPieceBitmap` 里烘焙（投影 + 图像 + 内圈高光 + 描边），
  主循环只做 `drawImage`。别把逐块 clip/stroke 挪进渲染循环。
- **`import.meta.env.DEV` 下的调试钩子** `window.__tessera` 用于自动化验证，
  生产构建必须保持被摇掉（不要在 DEV 判断之外暴露内部状态）。

## 交付前自检

```bash
pnpm typecheck          # 必须 0 错误
pnpm build              # 必须成功，并确认 precache 列表包含新资源
~/.devhub/devctl restart tessera dev --wait-ready
~/.devhub/devctl restart tessera preview --wait-ready
```

涉及交互/几何的改动，至少用无头浏览器实际拖一次并看截图，别只靠类型通过。
