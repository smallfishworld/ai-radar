# 云端 AI 分析与主动推送接入指南

AI Radar 默认运行在 **GitHub Actions + GitHub Pages 纯静态零成本模式**：前端不承载任何 API 密钥，所有采集、模型分析、数据校验、RSS/llms.txt 生成与推送均在 GitHub Actions 中完成，数据按日分片保存在独立的 `data` 分支（保持 `main` 代码提交历史干净）。

---

## 模式一：GitHub Actions 直连模型 API（API Mode）

1. 打开仓库 **Settings → Secrets and variables → Actions**。
2. 在 **Secrets** 中新增 `AI_API_KEY`。
3. 在 **Variables** 中配置以下变量（按服务商选择）：

| 服务商 | `AI_MODEL` | `AI_API_BASE_URL` | `AI_TOKEN_FIELD` |
| --- | --- | --- | --- |
| OpenAI | `gpt-4.1-mini` | `https://api.openai.com/v1` | `max_completion_tokens` |
| Gemini | `gemini-2.5-flash` | `https://generativelanguage.googleapis.com/v1beta/openai` | `max_tokens` |
| DeepSeek | `deepseek-chat` | `https://api.deepseek.com/v1` | `max_tokens` |
| Z.ai GLM | `glm-4.5-air` | `https://api.z.ai/api/paas/v4` | `max_tokens` |

4. 将 `AI_ANALYSIS_MODE` 设为 `api`。
5. 在 **Actions → Collect, test and deploy** 手动触发一次，勾选 `verify_ai=true` 验证模型返回并通过 Zod 双语 Schema 校验。

---

## 模式二：外部云端定时任务回填（Task Mode，免 API 计费）

每次采集都会自动生成公开的待分析队列：`https://<your-site>/data/analysis-queue.json`。

- 队列内置信号分层（模型发布 / 学术研究 / 行业动态 / 开源 Release）、单源配额上限与 Release 3 天冷却期。
- 每条待分析项都带有不可伪造的 SHA-256 `evidence` 指纹。
- 你可以配置 ChatGPT / Gemini 定时任务读取该队列，生成符合规范的中英双语 JSON 后，调用 GitHub `workflow_dispatch` API 提交到 `editorial_json` 参数：

```http
POST https://api.github.com/repos/smallfishworld/ai-radar/actions/workflows/update.yml/dispatches
Authorization: Bearer <Fine-grained PAT with Actions: write>
Content-Type: application/json

{
  "ref": "main",
  "inputs": {
    "editorial_json": "<serialized JSON>"
  }
}
```

工作流会自动校验批量大小、防重复提交、比对 `evidence` 哈希，通过后合并至 `data` 分支并重新发布 Pages。

---

## 可选：多渠道 Webhook 主动推送

在仓库 **Secrets** 中配置任意一个以下变量即可开启每日精选自动推送（未配置时自动跳过）：

- **Telegram**：`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`
- **飞书**：`FEISHU_WEBHOOK_URL`
- **钉钉**：`DINGTALK_WEBHOOK_URL`
- **Slack**：`SLACK_WEBHOOK_URL`
- **自定义 JSON Webhook**：`RADAR_WEBHOOK_URL`

可在 **Variables** 中微调触发阈值：`NOTIFY_MIN_IMPORTANCE`（默认 `75`）与 `NOTIFY_MAX_ITEMS`（默认 `5`）。
