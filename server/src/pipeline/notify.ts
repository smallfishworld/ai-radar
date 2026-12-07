import path from 'node:path';
import { config } from '../config';
import type { Digest, NewsItem } from '../types';
import { readJsonFile, writeJsonAtomic } from './static-output';

export interface NotifyResult {
  sent: string[];
  notifiedIds: string[];
  skipped: boolean;
}

export interface NotifyState {
  lastSentAt: string | null;
  sentIds: string[];
}

const MAX_SENT_HISTORY = 500;

/**
 * 过滤达到重要度阈值且尚未推送过的新情报，避免定时任务重复推送同一条新闻。
 */
export function selectUnsentItems(
  picks: NewsItem[],
  sentIds: Iterable<string>,
  minImportance = config.notify.minImportance,
  maxItems = config.notify.maxItems,
): NewsItem[] {
  const seen = new Set(sentIds);
  return picks
    .filter((item) => item.importance >= minImportance && !seen.has(item.id))
    .slice(0, maxItems);
}

function formatMessage(digest: Digest, items: NewsItem[], siteUrl: string): string {
  const lines = [
    `📡 AI Radar 精选更新 (${digest.date})`,
    '',
    digest.insight,
    '',
    ...items.map((item, i) => `${i + 1}. [${item.importance}] ${item.titleZh ?? item.title}\n   ${item.source} · ${item.url}`),
    '',
    `完整雷达：${siteUrl}`,
  ];
  return lines.join('\n');
}

async function postJson(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/**
 * 可选多渠道主动推送（Telegram / 飞书 / 钉钉 / Slack / Generic Webhook）。
 * 1. 未配置任何 Webhook 环境变量时静默跳过；
 * 2. 通过 dataDir/notify-state.json 持久化已推送 ID，确保同一条情报绝不重复推送；
 * 3. 单渠道失败只告警不阻断部署。
 */
export async function dispatchNotifications(
  digest: Digest,
  picks: NewsItem[],
  dataDir?: string,
): Promise<NotifyResult> {
  const n = config.notify;
  const hasAny = Boolean(
    (n.telegramBotToken && n.telegramChatId) ||
      n.feishuWebhook ||
      n.dingtalkWebhook ||
      n.slackWebhook ||
      n.genericWebhook,
  );
  if (!hasAny) return { sent: [], notifiedIds: [], skipped: true };

  const statePath = dataDir ? path.join(dataDir, 'notify-state.json') : null;
  const state = statePath
    ? await readJsonFile<NotifyState>(statePath, { lastSentAt: null, sentIds: [] })
    : { lastSentAt: null, sentIds: [] };

  const selected = selectUnsentItems(picks, state.sentIds, n.minImportance, n.maxItems);
  if (selected.length === 0) return { sent: [], notifiedIds: [], skipped: true };

  const text = formatMessage(digest, selected, config.siteUrl);
  const sent: string[] = [];

  const tasks: [string, () => Promise<void>][] = [];
  if (n.telegramBotToken && n.telegramChatId) {
    tasks.push([
      'telegram',
      () =>
        postJson(`https://api.telegram.org/bot${n.telegramBotToken}/sendMessage`, {
          chat_id: n.telegramChatId,
          text,
          disable_web_page_preview: true,
        }),
    ]);
  }
  if (n.feishuWebhook) {
    tasks.push([
      'feishu',
      () =>
        postJson(n.feishuWebhook, {
          msg_type: 'text',
          content: { text },
        }),
    ]);
  }
  if (n.dingtalkWebhook) {
    tasks.push([
      'dingtalk',
      () =>
        postJson(n.dingtalkWebhook, {
          msgtype: 'text',
          text: { content: text },
        }),
    ]);
  }
  if (n.slackWebhook) {
    tasks.push(['slack', () => postJson(n.slackWebhook, { text })]);
  }
  if (n.genericWebhook) {
    tasks.push([
      'webhook',
      () =>
        postJson(n.genericWebhook, {
          date: digest.date,
          insight: digest.insight,
          siteUrl: config.siteUrl,
          items: selected.map((i) => ({
            id: i.id,
            title: i.titleZh ?? i.title,
            url: i.url,
            source: i.source,
            importance: i.importance,
            category: i.category,
          })),
        }),
    ]);
  }

  for (const [channel, run] of tasks) {
    try {
      await run();
      sent.push(channel);
    } catch (error) {
      console.warn(`[notify] ${channel} failed:`, (error as Error).message);
    }
  }

  const notifiedIds = sent.length > 0 ? selected.map((i) => i.id) : [];
  if (statePath && notifiedIds.length > 0) {
    const mergedIds = [...new Set([...state.sentIds, ...notifiedIds])].slice(-MAX_SENT_HISTORY);
    await writeJsonAtomic(statePath, {
      lastSentAt: new Date().toISOString(),
      sentIds: mergedIds,
    } satisfies NotifyState);
  }

  return { sent, notifiedIds, skipped: false };
}
