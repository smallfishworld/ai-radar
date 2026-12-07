import { fetchJSON } from './http';
import type { ModelInfo, ModelType } from '../types';
import { isoNow } from '../utils/text';

interface OpenRouterModel {
  id: string;
  name?: string;
  created?: number;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  architecture?: {
    modality?: string;
  };
}

interface OpenRouterResponse {
  data?: OpenRouterModel[];
}

const TRACKED_PREFIXES: { prefix: string; vendor: string; openSource: boolean | null; url: string }[] = [
  { prefix: 'openai/', vendor: 'OpenAI', openSource: false, url: 'https://platform.openai.com/docs/models' },
  { prefix: 'anthropic/', vendor: 'Anthropic', openSource: false, url: 'https://docs.anthropic.com/en/docs/about-claude/models' },
  { prefix: 'google/', vendor: 'Google', openSource: false, url: 'https://ai.google.dev/gemini-api/docs/models' },
  { prefix: 'deepseek/', vendor: 'DeepSeek', openSource: true, url: 'https://api-docs.deepseek.com/' },
  { prefix: 'qwen/', vendor: 'Alibaba Qwen', openSource: true, url: 'https://qwenlm.github.io/' },
  { prefix: 'meta-llama/', vendor: 'Meta', openSource: true, url: 'https://llama.meta.com/' },
  { prefix: 'mistralai/', vendor: 'Mistral', openSource: true, url: 'https://docs.mistral.ai/' },
  { prefix: 'x-ai/', vendor: 'xAI', openSource: false, url: 'https://docs.x.ai/' },
  { prefix: 'z-ai/', vendor: 'Zhipu AI', openSource: true, url: 'https://docs.z.ai/' },
  { prefix: 'moonshotai/', vendor: 'Moonshot', openSource: true, url: 'https://platform.moonshot.cn/' },
  { prefix: 'minimax/', vendor: 'MiniMax', openSource: false, url: 'https://www.minimaxi.com/' },
];

function parsePerMTok(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  const perM = Math.round(n * 1_000_000 * 1000) / 1000;
  return perM;
}

function inferType(id: string, modality?: string): ModelType {
  if (/coder|code/i.test(id)) return 'code';
  if (/embed/i.test(id)) return 'embedding';
  if (/audio|whisper|tts/i.test(id)) return 'audio';
  if (modality && /image|vision|video/i.test(modality)) return 'vlm';
  return 'llm';
}

function normalizeModelKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * 从 OpenRouter 公开模型目录同步最新主流模型规格与价格，与人工维护的 catalog.json 合并。
 * 规则：人工核验条目永远优先，自动同步仅补全缺失字段或追加近期新发布的主流旗舰模型。
 */
export async function syncModelCatalog(manualModels: ModelInfo[]): Promise<{ models: ModelInfo[]; synced: number }> {
  const now = isoNow();
  const base: ModelInfo[] = manualModels.map((m) => ({
    ...m,
    catalogSource: m.catalogSource ?? 'manual',
  }));

  let remote: OpenRouterModel[] = [];
  try {
    const res = await fetchJSON<OpenRouterResponse>('https://openrouter.ai/api/v1/models', {
      timeoutMs: 15000,
    });
    remote = res.data ?? [];
  } catch (error) {
    console.warn('[catalog-sync] OpenRouter sync skipped:', (error as Error).message);
    return { models: base, synced: 0 };
  }

  const manualByKey = new Map<string, ModelInfo>();
  for (const m of base) {
    manualByKey.set(normalizeModelKey(m.name), m);
    manualByKey.set(normalizeModelKey(m.id), m);
  }

  // 先用远程价格/上下文补齐人工目录中留空的字段
  let synced = 0;
  const recentAdditions: ModelInfo[] = [];
  const oneYearAgo = Date.now() - 365 * 864e5;

  for (const item of remote) {
    if (!item.id || /:free$|:extended$|:beta$|:nitro$/i.test(item.id)) continue;
    const matchedVendor = TRACKED_PREFIXES.find((p) => item.id.startsWith(p.prefix));
    if (!matchedVendor) continue;

    const shortSlug = item.id.slice(matchedVendor.prefix.length);
    const displayName = (item.name ?? shortSlug).replace(/^[^:]+:\s*/, '').trim();
    const ctx = typeof item.context_length === 'number' && item.context_length > 0 ? item.context_length : null;
    const priceIn = parsePerMTok(item.pricing?.prompt);
    const priceOut = parsePerMTok(item.pricing?.completion);

    const existing =
      manualByKey.get(normalizeModelKey(displayName)) ||
      manualByKey.get(normalizeModelKey(shortSlug));

    if (existing) {
      let touched = false;
      if (existing.contextWindow == null && ctx != null) {
        existing.contextWindow = ctx;
        touched = true;
      }
      if (existing.priceInputPerMTok == null && priceIn != null) {
        existing.priceInputPerMTok = priceIn;
        touched = true;
      }
      if (existing.priceOutputPerMTok == null && priceOut != null) {
        existing.priceOutputPerMTok = priceOut;
        touched = true;
      }
      if (touched) {
        existing.syncedAt = now;
        synced += 1;
      }
      continue;
    }

    const createdMs = typeof item.created === 'number' ? item.created * 1000 : 0;
    if (createdMs < oneYearAgo) continue;
    if (!ctx) continue;

    const caps: string[] = [];
    if (item.architecture?.modality?.includes('image')) caps.push('多模态');
    if (/r1|o3|o4|thinking|reason/i.test(shortSlug)) caps.push('深度推理');
    if (/coder|code/i.test(shortSlug)) caps.push('代码生成');
    if (caps.length === 0) caps.push('通用对话');

    recentAdditions.push({
      id: `or-${item.id.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()}`,
      name: displayName,
      vendor: matchedVendor.vendor,
      type: inferType(shortSlug, item.architecture?.modality),
      releaseDate: createdMs ? new Date(createdMs).toISOString().slice(0, 10) : null,
      contextWindow: ctx,
      priceInputPerMTok: priceIn,
      priceOutputPerMTok: priceOut,
      openSource: matchedVendor.openSource,
      capabilities: caps,
      url: matchedVendor.url,
      verified: false,
      note: '规格与价格由 OpenRouter API 自动同步',
      catalogSource: 'openrouter',
      syncedAt: now,
    });
  }

  // 每个厂商最多自动补充 2 个最新模型，避免目录膨胀
  const addedPerVendor = new Map<string, number>();
  recentAdditions.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
  for (const model of recentAdditions) {
    const count = addedPerVendor.get(model.vendor) ?? 0;
    if (count >= 2) continue;
    addedPerVendor.set(model.vendor, count + 1);
    base.push(model);
    synced += 1;
  }

  return { models: base, synced };
}
