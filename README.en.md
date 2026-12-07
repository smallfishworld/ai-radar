# AI Radar

[简体中文](README.md) | **English**

[![License: MIT](https://img.shields.io/badge/license-MIT-3ddc97?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-3ddc97?style=flat-square)](package.json)
[![React](https://img.shields.io/badge/react-18-3ddc97?style=flat-square)](package.json)
[![GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-3ddc97?style=flat-square)](.github/workflows/update.yml)

> Less Noise. More Signal.
>
> Zero-server-cost automated AI intelligence radar: scheduled GitHub Actions collection, cross-language deduplication, dual-mode bilingual AI analysis, daily sharded persistence on a dedicated `data` branch, and a fast GitHub Pages SPA.

## Features

| Module | Description |
| --- | --- |
| **Today** | Top 10 daily picks + daily insight and weekly report with clickable `[1][2]` citations |
| **Live Feed** | Instant search, `⌘K` command palette, **custom Watchlist keywords**, **keyboard shortcuts (`J/K/Enter/S/O`)** |
| **Open Source Radar** | Multi-topic GitHub tracking with real 1-day & 7-day Star growth from daily snapshots |
| **Models** | Curated catalog + **OpenRouter API auto-sync** for context windows & pricing, side-by-side comparison |
| **Tools** | 60+ curated AI tools filterable by category, open-source status, and deployment |
| **Trends** | 7/30-day charts powered by `history-index.json` (volume, categories, tags, vendors, emerging topics) |
| **Archive & Saved** | Beijing-timezone sharded archive (`publications/YYYY-MM-DD.json`) + local bookmarks with Markdown export |
| **Open Endpoints** | Auto-generated **`feed.xml` (RSS 2.0)**, **`llms.txt` (AI Agent index)**, and optional **Webhook push** (Telegram / Feishu / DingTalk / Slack) |

## Local Development

Requires Node.js >= 22:

```bash
npm ci
npm run collect    # Collect live signals into public/data/, feed.xml, and llms.txt
npm run dev        # Start dev server at http://localhost:5173
npm run typecheck  # TypeScript check
npm test           # Run unit tests
npm run build      # Build static site into dist/
npm run e2e        # Run Playwright E2E tests
```

## Zero-Cost GitHub Pages Deployment

1. Enable **Settings → Pages → Source: GitHub Actions**.
2. Trigger **Actions → Collect, test and deploy** once manually (or push to `main`).
3. Collected data shards are persisted automatically on a dedicated **`data` branch**, keeping `main` commit history clean.
4. See [docs/cloud-analysis.md](docs/cloud-analysis.md) to configure optional bilingual AI analysis (API or scheduled cloud task) and Webhook notifications.

## License

[MIT](LICENSE) © smallfishworld
