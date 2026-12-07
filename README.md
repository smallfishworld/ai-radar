# AI Radar · AI 情报雷达

**简体中文** | [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-3ddc97?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-3ddc97?style=flat-square)](package.json)
[![React](https://img.shields.io/badge/react-18-3ddc97?style=flat-square)](package.json)
[![GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-3ddc97?style=flat-square)](.github/workflows/update.yml)

> Less Noise. More Signal.
>
> 零服务器成本的自动化 AI 行业情报雷达：GitHub Actions 定时采集、跨语言去重聚合、双模式双语 AI 分析、按日分片持久化与 GitHub Pages 极速呈现。

## 核心特性

| 模块 | 说明 |
| --- | --- |
| **今日情报** | 每日精选 10 条、带可点击引用角标 `[1][2]` 的每日洞察与每周行业观察 |
| **实时情报流** | 关键词搜索、`⌘K` 全局命令面板、**自定义关注词高亮**、**极客快捷键 (`J/K/Enter/S/O`)** |
| **GitHub 开源雷达** | 多主题检索 + 按日快照计算真实 1 天 / 7 天 Star 增量，不虚构历史 |
| **大模型动态** | 人工核验 + **OpenRouter API 自动同步**最新主流模型规格与价格，支持多模型参数对比 |
| **AI 工具发现** | 60+ 精选 AI 工具，按类别、开源性、部署方式筛选 |
| **趋势分析** | 基于 `history-index.json` 的 7/30 天采集趋势、领域分布、厂商动态与新兴标签发现 |
| **历史情报 & 我的收藏** | 按北京时间分片归档（`publications/YYYY-MM-DD.json`），本地收藏支持一键导出 Markdown |
| **开放生态接入** | 自动生成 **`feed.xml` (RSS 2.0)**、**`llms.txt` (AI Agent 索引)** 与多渠道 **Webhook 主动推送** |

## 架构概览

```text
30+ 数据源（RSS / HN / ShowHN / HF Daily Papers / arXiv / GitHub / OpenRouter）
        │
        ▼  GitHub Actions（每日 2 次：北京时间 08:00 / 17:00）
  清洗 → 跨语言实体/Jaccard 聚类 → 4 维评分 → 双模式双语 AI 分析
        │
        ├──▶ data 分支（按日分片持久化：latest.json / history-index.json / publications/ / history/）
        ├──▶ public/feed.xml & public/llms.txt
        ├──▶ 可选 Webhook 推送（Telegram / 飞书 / 钉钉 / Slack）
        └──▶ GitHub Pages 静态部署（React 18 + TypeScript + Tailwind + Recharts）
```

## 本地运行

需要 Node.js 22 或以上：

```bash
npm ci
npm run collect    # 采集真实数据并生成 public/data/、feed.xml、llms.txt
npm run dev        # 启动前端 http://localhost:5173
npm run typecheck  # TypeScript 类型检查
npm test           # 运行单元测试
npm run build      # 构建静态站点到 dist/
npm run e2e        # 运行 Playwright 端到端测试
```

## 零成本部署到 GitHub Pages

1. Fork 或推送本仓库到 GitHub，进入 **Settings → Pages**，将 Source 设为 **GitHub Actions**。
2. 进入 **Actions → Collect, test and deploy** 手动运行一次即可完成首次采集、测试与部署。
3. 采集产生的历史分片自动持久化在独立的 **`data` 分支**，不会污染 `main` 分支的代码提交历史。
4. 如需开启双语 AI 分析或 Telegram / 飞书 / 钉钉 / Slack 主动推送，详见 [云端 AI 分析与推送接入指南](docs/cloud-analysis.md)。

## License

[MIT](LICENSE) © smallfishworld
