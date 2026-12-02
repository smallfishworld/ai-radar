# AI Radar · AI 情报雷达

**简体中文** | [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-3ddc97?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-3ddc97?style=flat-square)](package.json)
[![React](https://img.shields.io/badge/react-18-3ddc97?style=flat-square)](package.json)

> Less Noise. More Signal.
>
> 自动采集全球 AI 行业信息，经去重、分类、评分与分析后，输出可长期运行的情报平台。

AI Radar 是一个真实可运行的全栈项目：Node.js 采集与分析服务 + React 前端，单进程部署，
内置定时采集调度、独立数据源适配器、AI Provider 抽象与降级策略。

## 功能

| 模块 | 说明 |
| --- | --- |
| 今日情报 | 按重要度与热度加权生成每日精选 10 条、每日洞察、每周观察 |
| 实时情报流 | 关键词搜索、分类 / 时间筛选、重要度 / 热度 / 时间排序、收藏 |
| GitHub 开源雷达 | 今日热门、本周热门、新兴潜力、持续增长；增长来自定时快照 |
| 大模型动态 | 主流厂商与开源模型目录、时间轴、参数对比，未知字段显示“未知” |
| AI 工具发现 | 按类别、开源状态、部署方式筛选的工具与资源导航 |
| 趋势分析 | 采集量、分类分布、关键词热度、厂商分布、关注度变化、新兴技术 |
| 历史情报 | 按日期回看每日精选与每周报告 |

## 技术栈

- 前端：React 18 + TypeScript + Vite + Tailwind CSS + Recharts + Lucide
- 服务端：Node.js 20 + TypeScript（esbuild 打包为单文件，运行时零外部依赖）
- 校验：Zod
- 数据：结构化 JSON 快照（可平滑替换为外部数据库）

## 架构

```
collectors/  ──▶  pipeline/  ──▶  store  ──▶  http api  ──▶  React
  适配器          清洗/去重/评分      内存+JSON       /api/*       页面
                    │
                    └── ai/  (Provider → OpenAI 兼容协议，可降级)
```

```
server/src/
  collectors/   hn.ts / showhn.ts / github.ts / arxiv.ts / huggingface.ts / hf-spaces.ts
                feeds.ts / rss.ts / http.ts
  pipeline/     classify.ts / score.ts / news.ts / digest.ts / run.ts
  ai/           provider.ts / analyzer.ts
  server.ts     HTTP 路由与视图聚合
  scheduler.ts  进程内定时调度
src/            前端
data/           seed.json（初始快照）· catalog.json（模型与工具目录，60 个工具）
scripts/        build-server.mjs · bootstrap-seed.ts
```

### 已接入数据源

| 类别 | 来源 |
| --- | --- |
| 开发者社区 | Hacker News、Show HN（新工具首发信号） |
| 官方 Blog | OpenAI、Google DeepMind / Google AI、Microsoft AI、AWS ML、NVIDIA、Hugging Face |
| 科技媒体 | TechCrunch AI、The Verge AI、MIT Technology Review、Ars Technica、The Decoder、量子位 |
| AI 工具与产品 | Product Hunt（按 AI 关键词过滤）、Hugging Face Spaces 趋势榜、GitHub `ai-tools` / `mcp-server` topics |
| 深度通讯 | Latent Space、Import AI、TLDR AI、Simon Willison、GitHub Blog / Changelog |
| 研究 | arXiv（cs.AI / cs.CL / cs.LG） |
| 开源生态 | GitHub Search、GitHub Releases（11 个官方仓库） |

### 新增数据源

实现 `server/src/collectors/types.ts` 中的 `Collector` 接口，并在
`server/src/collectors/index.ts` 注册即可；核心流程无需改动。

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

## 本地运行

```bash
npm install
npm run seed        # 可选：重新抓取一次真实快照写入 data/seed.json
npm run dev         # 前端 http://localhost:5173
npm run dev:server  # API  http://localhost:8000
```

生产构建与启动：

```bash
npm run build       # build/web（前端）+ build/server.mjs（服务端）+ build/html
npm start           # 需要先 npm run build:web，服务端直接读取 build/html/index.html
```

## 环境变量

复制 `.env.example` 为 `.env`（或直接在部署环境配置）：

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `AI_API_BASE_URL` | 兼容 OpenAI 的接口地址 | `https://api.openai.com/v1` |
| `AI_API_KEY` | API Key，未配置则进入聚合模式 | 空 |
| `AI_MODEL` | 主模型 | `gpt-4o-mini` |
| `AI_FALLBACK_MODELS` | 回退模型，逗号分隔 | 空 |
| `AI_TIMEOUT_MS` / `AI_MAX_CONCURRENCY` | 超时与并发 | 30000 / 3 |
| `AI_TOKEN_BUDGET` | 单轮采集 token 预算 | 120000 |
| `GITHUB_TOKEN` | 提升 GitHub API 配额（可选） | 空 |
| `DAILY_COLLECT_HOUR` | 每日自动采集时刻（Asia/Shanghai，0-23） | 8 |
| `SCHEDULER_POLL_MINUTES` | 调度轮询间隔，用于实例唤醒后补跑当天任务 | 10 |
| `PORT` | 监听端口 | 8000 |

## 自动采集调度

进程启动后先判断当天是否已采集：未采集则立即补跑，已采集则等到下一次轮询。
调度器每 `SCHEDULER_POLL_MINUTES` 分钟检查一次，只有“当天未采集且已过 `DAILY_COLLECT_HOUR`”时才执行，
因此每天最多自动采集一次，不会重复触发。前端首页的数据源面板会显示上次采集与下次自动采集时间。

> 平台在实例休眠期间不会执行进程内定时器。实例被访问唤醒后，调度器会在一个轮询周期内补跑当天任务；
> 若需要严格准点的每日采集，可在外部 cron 中每天调用一次 `POST /api/refresh`（接口限制 1 次/分钟）。

## 数据与降级策略

- **去重**：URL 归一化 + 标题 Jaccard 相似度；同一事件的多来源报道会聚合到一条并提升权重。
- **评分**：时效性 25% + 来源可信度 30% + 技术信号 25% + 互动热度 20%，输出 0–100。
- **增长**：只有存在历史快照时才计算，快照不足显示“暂不展示增长”，不虚构历史数据。
- **AI 不可用**：自动降级为信息聚合模式，站点全部功能继续可用，影响分析位置显示明确说明。
- **提示词注入**：外部内容统一经过 HTML 清洗、长度截断与 `<untrusted>` 包裹，并在系统提示中声明为不可信数据。
- **结构化输出**：AI 返回 JSON 经 Zod Schema 校验后才会写库，失败则保留规则结果。
- **容错**：单数据源失败只影响自身健康状态，不影响其它来源与站点运行。

## 持久化说明

运行时数据写入 `$TMPDIR/ai-radar/store.json`（原子写）。
容器重启或重新部署时，该临时目录可能被清空，服务会回退到仓库内 `data/seed.json` 的初始快照并继续采集。
如需跨部署长期保留全量历史，请将 `server/src/store.ts` 替换为外部数据库（如 Postgres / Redis）实现，
其余模块无需改动。

## 致谢与声明

外部内容版权归原作者所有，本项目仅做摘要与索引，遵循各平台使用条款与访问频率限制。

## License

[MIT](LICENSE) © smallfishworld
