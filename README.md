<p align="center">
  <img src="docs/banner.svg" alt="Tessera — multi-image collage in your browser" width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg" /></a>
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind-4-06b6d4?logo=tailwindcss&logoColor=white" />
  <img alt="PWA" src="https://img.shields.io/badge/PWA-offline--ready-5a0fc8?logo=pwa&logoColor=white" />
  <a href="https://github.com/Dynesshely/Tessera/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Dynesshely/Tessera?logo=github" /></a>
</p>

# Intro

**Tessera** turns a handful of photos into a single, polished image — right in your browser.

Choose one of seventeen ready-made layouts, or define a grid of your own. Drop your pictures
in, adjust each frame until the composition feels right, and export. No account, no upload,
no watermark.

It is built for the quiet, everyday work of arranging images: a travel recap, a product
moodboard, a family collage, a print for the wall.

- **Layouts that fit the story** — from a simple two-up to nine-panel grids, and layouts where
  one frame spans several cells.
- **Every frame is yours** — pan, zoom, and choose how each picture fills its cell.
- **Finish like a designer** — spacing, rounded corners, margins, background color or image,
  and an optional text watermark.
- **Export without surprises** — what you see is what you get, at the resolution you need:
  fixed width, or *original resolution* driven by your sharpest photo.
- **Private by design** — images are processed locally and never leave your device.
- **Works offline** — installable as a PWA and fully usable without a network.

# How to Use

1. **Add images** — drag and drop as many pictures as you like, or pick them from your device.
2. **Pick a layout** — start from a preset, or build a custom grid that matches your idea.
3. **Fit the frames** — drag inside a cell to reposition, scroll to zoom, and choose how each
   photo fills its space.
4. **Style the board** — tune gaps, corners, margins, background, and watermark until the whole
   piece reads as one image.
5. **Export** — download as PNG or JPG, at a fixed width or at original resolution, or copy the
   result straight to your clipboard.

Run it locally:

```bash
git clone https://github.com/Dynesshely/Tessera.git
cd Tessera
pnpm install
pnpm dev
```

Then open the address printed in the terminal.

# How to Contribute

Contributions of every kind are welcome — bug reports, layout ideas, translations, and code.

- **Found a bug or have an idea?** Open an issue with a clear description and, if possible, a
  minimal example.
- **Prefer to build it?** Fork the repository, create a focused branch, and open a pull request.
- **Before you start**, skim [`DECISIONS.md`](DECISIONS.md) — it records why the project works
  the way it does — and [`AGENTS.md`](AGENTS.md) for the conventions used by human and AI
  collaborators alike.
- **Keep it light.** Tessera deliberately avoids UI frameworks and runtime dependencies; a
  contribution that respects that philosophy is much easier to merge.
- **Check your work** with `pnpm typecheck` and `pnpm build` before opening a pull request.

The interface is currently written in Chinese; internationalization help is especially welcome.

# Structure

```
Tessera/
├── src/
│   ├── core/          # Layout engine, compositing, image pipeline, persistence
│   └── components/    # Stage, panels and toolbars that make up the interface
├── public/            # Icons, embedded fonts and PWA assets
├── docs/              # Project artwork, including the README banner
├── DECISIONS.md       # Why the project is built the way it is
├── AGENTS.md          # Conventions for contributors and AI collaborators
└── vite.config.ts     # Build pipeline and PWA configuration
```

# Tech Stack

| Layer | Choice |
| --- | --- |
| UI | Vue 3 with the Composition API |
| Build | Vite, TypeScript |
| Styling | Tailwind CSS |
| Rendering | Canvas 2D |
| Offline | Service Worker via Workbox (PWA) |
| Storage | IndexedDB — local projects and source images |

Everything runs in the browser. There is no backend and no runtime dependency on third-party
services.

# Star History

<p align="center">
  <a href="https://star-history.com/#Dynesshely/Tessera&Date&theme=dark>
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=Dynesshely/Tessera&type=Date&theme=dark />
  </a>
</p>

# License

Tessera is released under the **GNU Affero General Public License v3.0**.

You are free to use, study, modify, and distribute this software. If you run a modified version
as a network service, the AGPL requires you to make the corresponding source code available to
its users.

Copyright (C) 2026 Dynesshely.

See [`LICENSE`](LICENSE) for the full text.
