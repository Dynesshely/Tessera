# Tessera · 项目约定（给 AI 协作者）

面向在本仓库里干活的 agent。全局规则见 `~/.dsh/AGENTS.md`，这里只写本项目专属的。

## 这是什么

**多图拼接工具**：把多张图片按预置网格或自定义网格拼成一张图，纯前端、无后端、
私有部署（不发布 npm 包）。产品名就是 **Tessera**。

> ⚠️ 本仓库第一版是一个拼图*游戏*，已按用户要求推倒重做（见 `DECISIONS.md` D0）。
> git 历史里还留着那套代码；**不要**因为看到历史就以为产品是游戏。

## 先读

- `DECISIONS.md` —— 已定的技术决策与**为什么**（改架构前必须读，别推翻重来）
- `README.md` —— 功能、命令、已知坑

## 硬约束

1. **端口不许漂移**：`vite.config.ts` 里 `dev = 52750` / `preview = 52751`，
   `host: '0.0.0.0'`、`strictPort: true`。改端口要同时改 DevHub 登记。
2. **DevHub 只管端口登记，进程交给 systemd**（2026-11-03 新规）：
   `devctl` 已没有 `start/stop/restart`。本项目 dev 服务 =
   `devhub-tessera-dev.service`（端口 52750，unit 由 `devctl unit render` 生成，不要手抄）。
   - 启停：`systemctl --user {start|stop|restart} devhub-tessera-dev.service`
   - 日志：`journalctl --user -u devhub-tessera-dev.service -f`
   - 改 unit 后必须 `systemctl --user daemon-reload`
   - 端口改动/新增服务：先 `devctl check <port>`，再 `devctl register`，再 `unit render`；
     并保持 `ports.json` 与 unit 一致（R13）
   - **启动后不得擅自停止/重启**：只有用户在当前会话明确要求时才动（R3）；
     会话结束、任务完成都不是关闭理由（R10）
   - 禁止 `pkill` / `killall` / 裸 `pnpm dev &` / `nohup` / `run_in_background` 起长驻服务（R2/R5）
3. **运行期不许有任何外部请求**：不加 CDN、不加远程字体、不加第三方接口。
   离线可用是硬需求（Service Worker 预缓存 + 零外部依赖共同保证）。
   新增静态资源请放进 `public/` 或 `src/assets/`，并确认 workbox glob 会带上它。
4. **不引入 UI 组件库**：Tailwind class 直接写。图标用内联 SVG。
5. **TypeScript 锁 5.x**：`typescript@7` 会让 `vue-tsc` 崩溃（缺 `./lib/tsc` 导出）。
6. **中文字体子集必须跟着文案更新**：`public/fonts/tessera-cjk.woff2` 只含 UI 用到的字形，
   而且**缺字时是整字消失（不是豆腐块）**。任何中文文案改动后，按 README
   「中文字体是内嵌子集」一节重新生成，否则新字会看不见。

## 改代码时注意

- **布局只有一套真相**：格子矩形一律走 `core/layout.ts` 的 `computeRects()`。
  渲染、模板缩略图、命中测试、交互数学都必须复用它，不要在别处另算一套，
  否则缩略图/预览/导出会互相不一致。
- **预览与导出必须共用 `drawComposition()`**：预览态只是多画选中框与空格占位。
  给导出单独写一套绘制是明确的错误方向。
- **取景参数保持归一化**：`panX/panY ∈ [-1,1]` + `zoom` + `fit`，
  不要改成像素偏移（换布局/比例后会算错，出现露白边）。
  交互与渲染都通过 `imageTransform()` 取落点与可平移范围。
- **拖动语义是"图片跟手"**：向右拖 → `panX` 增大（图片右移）；方向键同理。
- **导出分辨率有两种模式**：`project.outputMode = 'fixed' | 'auto'`。
  `auto` 由 `store.autoResolution` 用不动点迭代推导（基准 = 需求最苛刻的那张图 1:1），
  不要在别处另写一套算法，也不要把它改成"取最小的分辨率"。
- **状态变化会自动落盘**：`store.init()` 里注册了 `watch(project, …, { deep: true })`，
  新增状态字段放 `project` 里即可持久化，不要另外手写保存调用。
- **`import.meta.env.DEV` 下的调试钩子** `window.__tessera` 供自动化验证使用，
  生产构建必须保持被摇掉（不要在 DEV 判断之外暴露内部状态）。

## 交付前自检

```bash
pnpm typecheck          # 必须 0 错误
pnpm build              # 必须成功，并确认 precache 包含新资源
# 服务状态确认（不要为了"验证"而重启：R3/R10）
systemctl --user status devhub-tessera-dev.service --no-pager
~/.devhub/devctl check 52750
```

需要重启开发服务器时，必须是用户明确要求，然后：

```bash
systemctl --user restart devhub-tessera-dev.service
```

交互/渲染改动至少要跑一次真实拖拽 + 截图确认，别只靠类型通过。
