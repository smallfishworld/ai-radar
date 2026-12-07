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

export const githubReposCollector: Collector = {
  id: 'github-repos',
  name: 'GitHub Trending',
  kind: 'api',
  intervalMinutes: 60,
  async run() {
    const repos = new Map<string, Repo>();
    for (const search of GITHUB_SEARCHES) {
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
        search.query,
      )}&sort=stars&order=desc&per_page=12`;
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
