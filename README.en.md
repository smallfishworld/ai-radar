# AI Radar

[简体中文](README.md) | **English**

[![License: MIT](https://img.shields.io/badge/license-MIT-3ddc97?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-3ddc97?style=flat-square)](package.json)
[![React](https://img.shields.io/badge/react-18-3ddc97?style=flat-square)](package.json)

> Less Noise. More Signal.
>
> An always-on intelligence platform that automatically collects AI industry news worldwide, then deduplicates, classifies, scores and analyses it.

AI Radar is a real, runnable full-stack project: a Node.js collection and analysis service plus a React frontend, deployed as a single process. It ships with a daily collection scheduler, pluggable source adapters, an AI provider abstraction and a graceful degradation strategy.

## Features

| Module | What it does |
| --- | --- |
| Today | Daily top 10 picks weighted by importance and heat, daily insight, weekly observation |
| Live feed | Keyword search, category / time filters, sort by importance / heat / time, bookmarks |
| GitHub radar | Today's hot, this week's hot, emerging and sustained-growth repos; growth comes from scheduled snapshots |
| Model updates | Vendor and open-model catalog, release timeline, spec comparison; unknown fields stay unknown |
| AI tools | Curated directory filterable by category, open-source status and deployment model |
| Trends | Collection volume, category distribution, keyword heat, vendor activity, attention shift, emerging topics |
| Archive | Browse past daily picks and weekly reports by date |

## Tech stack

- Frontend: React 18 + TypeScript + Vite + Tailwind CSS + Recharts + Lucide
- Server: Node.js 20 + TypeScript (bundled into a single file with esbuild, zero runtime dependencies)
- Validation: Zod
- Storage: structured JSON snapshots (swappable for an external database)

## Architecture

```
collectors/  ──▶  pipeline/  ──▶  store  ──▶  http api  ──▶  React
  adapters        clean/dedup/score   memory+JSON    /api/*       pages
                    │
                    └── ai/  (Provider → OpenAI-compatible protocol, degradable)
```

```
server/src/
  collectors/   hn.ts / showhn.ts / github.ts / arxiv.ts / huggingface.ts / hf-spaces.ts
                feeds.ts / rss.ts / http.ts
  pipeline/     classify.ts / score.ts / news.ts / digest.ts / run.ts
  ai/           provider.ts / analyzer.ts
  server.ts     HTTP routes and view aggregation
  scheduler.ts  in-process daily scheduler
src/            frontend
data/           seed.json (initial snapshot) · catalog.json (models and tools, 60 tools)
scripts/        build-server.mjs · bootstrap-seed.ts
```

### Data sources

| Category | Sources |
| --- | --- |
| Developer community | Hacker News, Show HN (first signal of new tools) |
| Official blogs | OpenAI, Google DeepMind / Google AI, Microsoft AI, AWS ML, NVIDIA, Hugging Face |
| Tech media | TechCrunch AI, The Verge AI, MIT Technology Review, Ars Technica, The Decoder, 量子位 |
| AI tools & products | Product Hunt (filtered by AI keywords), Hugging Face Spaces trending, GitHub `ai-tools` / `mcp-server` topics |
| Newsletters | Latent Space, Import AI, TLDR AI, Simon Willison, GitHub Blog / Changelog |
| Research | arXiv (cs.AI / cs.CL / cs.LG) |
| Open source | GitHub Search, GitHub Releases (11 official repositories) |

### Adding a source

Implement the `Collector` interface in `server/src/collectors/types.ts` and register it in
`server/src/collectors/index.ts`. The core pipeline needs no changes.

```ts
export const myCollector: Collector = {
  id: 'my-source',
  name: 'My Source',
  kind: 'rss',
  intervalMinutes: 30,
  async run() {
    return { items: [/* RawItem */] };
  },
};
```

## Running locally

```bash
npm install
npm run seed        # optional: fetch a fresh real snapshot into data/seed.json
npm run dev         # frontend http://localhost:5173
npm run dev:server  # api      http://localhost:8000
```

Production build and start:

```bash
npm run build       # build/web (frontend) + build/server.mjs (server) + build/html
npm start           # the server reads build/html/index.html directly
```

## Environment variables

Copy `.env.example` to `.env`, or configure them in your deployment environment:

| Variable | Description | Default |
| --- | --- | --- |
| `AI_API_BASE_URL` | OpenAI-compatible endpoint | `https://api.openai.com/v1` |
| `AI_API_KEY` | API key; when empty the app runs in aggregation mode | empty |
| `AI_MODEL` | Primary model | `gpt-4o-mini` |
| `AI_FALLBACK_MODELS` | Fallback models, comma separated | empty |
| `AI_TIMEOUT_MS` / `AI_MAX_CONCURRENCY` | Timeout and concurrency | 30000 / 3 |
| `AI_TOKEN_BUDGET` | Token budget per collection run | 120000 |
| `GITHUB_TOKEN` | Raises GitHub API quota (optional) | empty |
| `DAILY_COLLECT_HOUR` | Daily collection hour (Asia/Shanghai, 0-23) | 8 |
| `SCHEDULER_POLL_MINUTES` | Poll interval used to catch up after a wake-up | 10 |
| `PORT` | Listening port | 8000 |

## Collection schedule

On startup the server first checks whether collection already happened today: if not, it
runs immediately; otherwise it waits for the next poll. The scheduler checks every
`SCHEDULER_POLL_MINUTES` minutes and only runs when "not yet collected today and past
`DAILY_COLLECT_HOUR`", so collection happens at most once per day. The home page shows
both the last run and the next scheduled run.

> Hosting platforms do not execute in-process timers while an instance is asleep. After an
> instance wakes up, the scheduler catches up within one poll interval. If you need a strict
> daily run, call `POST /api/refresh` from an external cron once a day (rate limited to once
> per minute).

## Data handling and degradation

- **Deduplication**: URL normalisation plus title Jaccard similarity; multi-source coverage of the same event is merged into one item with a higher weight.
- **Scoring**: freshness 25% + source credibility 30% + technical signal 25% + engagement 20%, normalised to 0–100.
- **Growth**: computed only when historical snapshots exist; otherwise the UI says growth is unavailable instead of inventing history.
- **AI unavailable**: the app degrades to aggregation mode; every feature keeps working and analysis slots explain why they are empty.
- **Prompt injection**: external content is HTML-sanitised, truncated and wrapped in `<untrusted>` tags, and declared untrusted in the system prompt.
- **Structured output**: AI responses are validated with a Zod schema before being stored; failures keep the rule-based result.
- **Fault tolerance**: a failing source only affects its own health status, never other sources or the site.

## Persistence

Runtime data is written to `$TMPDIR/ai-radar/store.json` with atomic writes. On container
restart or redeployment that directory may be cleared, in which case the server falls back
to `data/seed.json` and keeps collecting. To keep full history across deployments, replace
`server/src/store.ts` with an external database implementation (Postgres, Redis, …); no
other module needs to change.

## Credits

External content belongs to its original authors. This project only indexes and summarises
it, respecting each platform's terms of service and rate limits.

## License

[MIT](LICENSE) © smallfishworld