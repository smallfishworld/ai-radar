import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config';
import type { ModelInfo, NewsItem, Repo, SourceHealth, StoreState, ToolInfo } from './types';
import seed from '../../data/seed.json';
import catalog from '../../data/catalog.json';
import { isoNow } from './utils/text';

interface SeedFile {
  generatedAt: string;
  news: NewsItem[];
  repos: Repo[];
  sources: Record<string, SourceHealth>;
}

const seedData = seed as unknown as SeedFile;
const catalogData = catalog as unknown as { models: ModelInfo[]; tools: ToolInfo[] };

function emptyState(): StoreState {
  return {
    schema: 1,
    meta: {
      createdAt: isoNow(),
      updatedAt: null,
      lastRunAt: null,
      lastRunStatus: 'idle',
      seedGeneratedAt: seedData.generatedAt ?? null,
      aiEnabled: config.ai.enabled,
      aiModel: config.ai.enabled ? config.ai.model : null,
    },
    news: [],
    repos: [],
    models: catalogData.models ?? [],
    tools: catalogData.tools ?? [],
    digests: {},
    reports: {},
    sources: {},
    runs: [],
    aiCache: {},
  };
}

function fromSeed(): StoreState {
  const state = emptyState();
  state.news = (seedData.news ?? []).map((item) => ({ ...item }));
  state.repos = (seedData.repos ?? []).map((item) => ({ ...item }));
  state.sources = { ...(seedData.sources ?? {}) };
  state.meta.updatedAt = seedData.generatedAt ?? isoNow();
  // 用快照生成时间作为“上次采集时间”，避免每次全新实例启动都立刻重复采集
  state.meta.lastRunAt = seedData.generatedAt ?? null;
  state.meta.lastRunStatus = 'ok';
  return state;
}

export class Store {
  private state: StoreState = fromSeed();
  private file: string;
  private saving: Promise<void> | null = null;
  private dirty = false;

  constructor(dir = config.dataDir) {
    this.file = path.join(dir, 'store.json');
  }

  async init(): Promise<void> {
    await mkdir(path.dirname(this.file), { recursive: true });
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as StoreState;
      this.state = this.migrate(parsed);
    } catch {
      this.state = fromSeed();
      this.dirty = true;
      await this.persist();
    }
  }

  private migrate(parsed: StoreState): StoreState {
    const base = emptyState();
    return {
      ...base,
      ...parsed,
      meta: { ...base.meta, ...parsed.meta, aiEnabled: config.ai.enabled, aiModel: config.ai.enabled ? config.ai.model : null },
      models: parsed.models?.length ? parsed.models : base.models,
      tools: parsed.tools?.length ? parsed.tools : base.tools,
      runs: (parsed.runs ?? []).slice(-40),
      aiCache: parsed.aiCache ?? {},
      reports: parsed.reports ?? {},
    };
  }

  get(): StoreState {
    return this.state;
  }

  mutate(fn: (state: StoreState) => void): void {
    fn(this.state);
    this.state.meta.updatedAt = isoNow();
    if (this.state.news.length > config.maxNews) {
      this.state.news = this.state.news
        .slice()
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, config.maxNews);
    }
    this.dirty = true;
  }

  async persist(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    if (this.saving) {
      await this.saving;
      return this.persist();
    }
    this.saving = this.writeAtomic().finally(() => {
      this.saving = null;
    });
    await this.saving;
  }

  private async writeAtomic(): Promise<void> {
    const payload = JSON.stringify(this.state);
    const tmp = `${this.file}.${process.pid}.tmp`;
    try {
      await writeFile(tmp, payload, 'utf8');
      await rename(tmp, this.file);
    } catch (error) {
      // 运行时文件系统可能不可写：数据仍在内存中，站点继续可用。
      console.warn('[store] persist failed:', (error as Error).message);
    }
  }

  exportJSON(): string {
    return JSON.stringify(this.state, null, 2);
  }
}

export const store = new Store();
