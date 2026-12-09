import { GITHUB_RELEASE_WATCHLIST, GITHUB_SEARCHES, config } from '../config';
import { fetchJSON } from './http';
import type { Collector, RawItem } from './types';
import type { Repo } from '../types';
import { dateKey, daysSince, isoNow, truncate } from '../utils/text';

interface GithubRepo {
  id: number;
  full_name: string;
  name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  license: { spdx_id: string | null; name: string } | null;
  topics?: string[];
  created_at: string;
  pushed_at: string;
  archived: boolean;
}

interface GithubSearchResponse {
  items: GithubRepo[];
}

interface GithubRelease {
  tag_name: string;
  name: string | null;
  html_url: string;
  body: string | null;
  published_at: string | null;
  prerelease: boolean;
  draft: boolean;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
  };
  if (config.githubToken) headers.authorization = `Bearer ${config.githubToken}`;
  return headers;
}

function activityOf(pushedAt: string): Repo['activity'] {
  const days = daysSince(pushedAt);
  if (days <= 2) return 'very-active';
  if (days <= 14) return 'active';
  if (days <= 45) return 'moderate';
  if (days <= 180) return 'quiet';
  return 'unknown';
}

function toRepo(repo: GithubRepo): Repo {
  return {
    id: repo.full_name,
    fullName: repo.full_name,
    name: repo.name,
    description: truncate(repo.description ?? '', 220),
    url: repo.html_url,
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    language: repo.language,
    license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : null,
    topics: (repo.topics ?? []).slice(0, 8),
    createdAt: repo.created_at,
    pushedAt: repo.pushed_at,
    activity: activityOf(repo.pushed_at),
    valueAnalysis: null,
    snapshots: [{ date: dateKey(), stars: repo.stargazers_count, forks: repo.forks_count }],
    growthDay: null,
    growthWeek: null,
    discoveredAt: isoNow(),
  };
}

function daysAgoDate(days: number, now = Date.now()): string {
  return new Date(now - days * 86_400_000).toISOString().slice(0, 10);
}

const AI_TRENDING_PATTERN =
  /\b(ai|llm|gpt|claude|gemini|deepseek|qwen|llama|mistral|agent|agents|mcp|rag|diffusion|transformer|neural|embedding|vector|copilot|vllm|ollama|inference|multimodal|whisper|tts|asr|speech|vision|machine[- ]learning|deep[- ]learning|prompt|eval|benchmark|langchain|langgraph|autogen|crewai|comfyui|fine[- ]tun\w*|openclaw|codex)\b/i;

async function fetchGithubTrendingAI(): Promise<{ fullName: string; starsToday: number | null }[]> {
  try {
    const res = await fetch('https://github.com/trending?since=daily', {
      signal: AbortSignal.timeout(10000),
      headers: {
        'user-agent': config.userAgent,
        accept: 'text/html',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const articles = html.match(/<article class="Box-row">[\s\S]*?<\/article>/g) ?? [];
    const matched: { fullName: string; starsToday: number | null }[] = [];

    for (const block of articles) {
      const repoMatch = block.match(/<h2[^>]*>[\s\S]*?href="\/([^/"\s]+\/[^/"\s]+)"/);
      if (!repoMatch?.[1]) continue;
      const fullName = repoMatch[1].trim();
      const descMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/);
      const desc = (descMatch?.[1] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!AI_TRENDING_PATTERN.test(`${fullName} ${desc}`)) continue;

      const todayMatch = block.match(/([\d,]+)\s+stars\s+today/i);
      const starsToday = todayMatch ? Number(todayMatch[1].replace(/,/g, '')) : null;
      matched.push({
        fullName,
        starsToday: Number.isFinite(starsToday) ? starsToday : null,
      });
      if (matched.length >= 12) break;
    }
    return matched;
  } catch (error) {
    console.warn('[github] trending page fetch skipped:', (error as Error).message);
    return [];
  }
}

function buildDynamicSearches(now = Date.now()): { id: string; query: string; sort: 'stars' | 'updated'; perPage: number }[] {
  const d3 = daysAgoDate(3, now);
  const d7 = daysAgoDate(7, now);
  const d30 = daysAgoDate(30, now);
  return [
    {
      id: 'new-7d',
      query: `(ai OR llm OR agent OR mcp OR rag OR multimodal) created:>${d7} stars:>25`,
      sort: 'stars',
      perPage: 15,
    },
    {
      id: 'new-30d',
      query: `(ai OR llm OR agent OR mcp OR "coding agent" OR "ai-agent") created:>${d30} stars:>120`,
      sort: 'stars',
      perPage: 15,
    },
    {
      id: 'active-rising',
      query: `(topic:llm OR topic:ai-agent OR topic:mcp-server OR topic:ai-tools) pushed:>${d3} stars:80..15000`,
      sort: 'updated',
      perPage: 15,
    },
    ...GITHUB_SEARCHES.map((s) => ({ id: s.id, query: s.query, sort: 'stars' as const, perPage: 8 })),
  ];
}

export const githubReposCollector: Collector = {
  id: 'github-repos',
  name: 'GitHub Trending',
  kind: 'api',
  intervalMinutes: 60,
  async run() {
    const repos = new Map<string, Repo>();

    // 1. 优先抓取 GitHub Trending Daily 中的 AI 相关项目（捕获当日真实 Star 飙升）
    const trendingToday = await fetchGithubTrendingAI();
    for (const entry of trendingToday) {
      try {
        const repo = await fetchJSON<GithubRepo>(`https://api.github.com/repos/${entry.fullName}`, {
          headers: authHeaders(),
          timeoutMs: 12000,
        });
        if (repo.archived) continue;
        const mapped = toRepo(repo);
        if (entry.starsToday != null && entry.starsToday > 0) {
          mapped.growthDay = entry.starsToday;
        }
        repos.set(repo.full_name, mapped);
      } catch (error) {
        console.warn(`[github] trending repo "${entry.fullName}" failed:`, (error as Error).message);
      }
    }

    // 2. 动态滚动窗口检索（近 7 天新秀 / 近 30 天黑马 / 近 3 天活跃中小项目）+ 生态基准检索
    for (const search of buildDynamicSearches()) {
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
        search.query,
      )}&sort=${search.sort}&order=desc&per_page=${search.perPage}`;
      try {
        const data = await fetchJSON<GithubSearchResponse>(url, { headers: authHeaders(), timeoutMs: 15000 });
        for (const repo of data.items ?? []) {
          if (repo.archived) continue;
          if (!repos.has(repo.full_name)) repos.set(repo.full_name, toRepo(repo));
        }
      } catch (error) {
        // 单个检索失败不应影响其它检索
        console.warn(`[github] search "${search.id}" failed:`, (error as Error).message);
      }
    }
    return { repos: [...repos.values()] };
  },
};

const UNSTABLE_RELEASE = /(?:^|[.\s_0-9-])(?:alpha|beta|rc|nightly|canary|preview|pre-release|dev)(?:\d|[.\s_-]|$)/i;

export const githubReleasesCollector: Collector = {
  id: 'github-releases',
  name: 'GitHub Releases',
  kind: 'api',
  intervalMinutes: 120,
  async run() {
    const items: RawItem[] = [];
    for (const repo of GITHUB_RELEASE_WATCHLIST) {
      try {
        const releases = await fetchJSON<GithubRelease[]>(
          `https://api.github.com/repos/${repo}/releases?per_page=3`,
          { headers: authHeaders(), timeoutMs: 15000 },
        );
        for (const release of releases ?? []) {
          if (release.draft || release.prerelease || !release.published_at) continue;
          const version = release.tag_name;
          if (UNSTABLE_RELEASE.test(version) || UNSTABLE_RELEASE.test(release.name ?? '')) continue;
          const body = (release.body ?? '').replace(/\r/g, '');
          items.push({
            title: `${repo} 发布 ${version}`,
            url: release.html_url,
            summary: truncate(body.replace(/[#*`>|-]/g, ' ').replace(/\s+/g, ' ').trim(), 400) || `${repo} 发布新版本 ${version}`,
            publishedAt: release.published_at,
            source: 'GitHub Releases',
            sourceType: 'api',
            suggestedCategory: 'oss',
            tags: ['Release', repo.split('/')[1]],
            language: 'en',
          });
        }
      } catch (error) {
        console.warn(`[github] releases for ${repo} failed:`, (error as Error).message);
      }
    }
    return { items };
  },
};
