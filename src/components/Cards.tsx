import { ArrowUpRight, BookOpen, GitFork, Sparkles, Star, TrendingUp } from 'lucide-react';
import type { ModelInfo, Repo, ToolInfo } from '../types';
import { useI18n } from '../lib/i18n';
import { formatContext, formatDate, formatNumber, formatPrice, relativeTime } from '../lib/format';
import { Badge } from './ui';

const LANG_COLORS: Record<string, string> = {
  Python: '#3572A5',
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Rust: '#dea584',
  Go: '#00ADD8',
  'C++': '#f34b7d',
  C: '#555555',
  Java: '#b07219',
  'Jupyter Notebook': '#DA5B0B',
  Shell: '#89e051',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
};

export function RepoCard({ repo, compact = false }: { repo: Repo; compact?: boolean }) {
  const { t, lang } = useI18n();
  const summary =
    lang === 'en'
      ? (repo.summaryEn || repo.description || '—')
      : (repo.summaryZh || repo.description || '—');
  const langColor = (repo.language && LANG_COLORS[repo.language]) || 'var(--accent)';
  const zreadUrl = `https://zread.ai/${repo.fullName}`;
  const deepwikiUrl = `https://deepwiki.com/${repo.fullName}`;
  const createdMs = Date.parse(repo.createdAt);
  const isNew = !Number.isNaN(createdMs) && Date.now() - createdMs <= 30 * 86_400_000;
  const hasDayGain = repo.growthDay != null && repo.growthDay > 0;
  const hasWeekGain = !hasDayGain && repo.growthWeek != null && repo.growthWeek > 0;

  return (
    <article className="panel panel-hover group flex flex-col gap-2.5 p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <a
              href={repo.url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-[13.5px] font-medium text-ink hover:text-[color:var(--accent)]"
            >
              <span className="truncate">{repo.fullName}</span>
              <ArrowUpRight size={13} className="shrink-0 text-faint" />
            </a>
            {isNew && (
              <span className="shrink-0 rounded bg-[color:var(--accent-dim)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[color:var(--accent)]">
                {t('repos.newBadge')}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2">
            <span className="num inline-flex items-center gap-1 rounded-md border border-line bg-elevated/70 px-1.5 py-0.5 font-medium text-ink">
              <Star size={11} className="text-[color:var(--amber)]" fill="currentColor" />
              {formatNumber(repo.stars)}
            </span>
            {hasDayGain && (
              <span className="num inline-flex items-center gap-0.5 rounded-md border border-[color:var(--accent)]/35 bg-[color:var(--accent-dim)] px-1.5 py-0.5 font-medium text-[color:var(--accent)]">
                <TrendingUp size={10} />+{formatNumber(repo.growthDay!)} {t('repos.todayGain')}
              </span>
            )}
            {hasWeekGain && (
              <span className="num inline-flex items-center gap-0.5 rounded-md border border-[color:var(--accent)]/30 bg-[color:var(--accent-dim)] px-1.5 py-0.5 font-medium text-[color:var(--accent)]">
                <TrendingUp size={10} />+{formatNumber(repo.growthWeek!)}/{t('repos.weekGain')}
              </span>
            )}
            {repo.language && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-line px-1.5 py-0.5 text-muted">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: langColor }} />
                {repo.language}
              </span>
            )}
            <span className="num inline-flex items-center gap-1 text-faint">
              <GitFork size={11} /> {formatNumber(repo.forks)}
            </span>
            {repo.license && <span className="text-faint">{repo.license}</span>}
          </div>
        </div>
        {repo.analysisMode === 'ai' && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[color:var(--accent-dim)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--accent)]">
            <Sparkles size={10} /> AI
          </span>
        )}
      </div>

      <p className={`text-[12.5px] leading-relaxed text-muted ${compact ? 'line-clamp-2' : 'line-clamp-3'}`}>
        {summary}
      </p>

      {!compact && repo.highlights && repo.highlights.length > 0 && (
        <ul className="space-y-1 text-[11.5px] text-muted/90">
          {repo.highlights.slice(0, 3).map((hl) => (
            <li key={hl} className="flex items-start gap-1.5">
              <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-[color:var(--accent)]" />
              <span className="line-clamp-1">{hl}</span>
            </li>
          ))}
        </ul>
      )}

      {repo.topics.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {repo.topics.slice(0, compact ? 3 : 4).map((topic) => (
            <span key={topic} className="rounded bg-elevated px-1.5 py-0.5 text-[10px] text-faint">
              {topic}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[11px]">
        <div className="flex items-center gap-1.5">
          <a
            href={zreadUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-muted transition hover:border-line-strong hover:text-ink"
          >
            <BookOpen size={11} />
            Zread
          </a>
          <a
            href={deepwikiUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-muted transition hover:border-line-strong hover:text-ink"
          >
            <BookOpen size={11} />
            DeepWiki
          </a>
        </div>
        <span className="text-[10.5px] text-faint">
          {repo.pushedAt ? relativeTime(repo.pushedAt, lang) : t('common.unknown')}
        </span>
      </div>
    </article>
  );
}

export function ModelItem({ model }: { model: ModelInfo }) {
  const { t } = useI18n();
  return (
    <a
      href={model.url}
      target="_blank"
      rel="noreferrer noopener"
      className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-elevated"
    >
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-elevated text-[11px] font-semibold text-muted">
        {model.vendor.slice(0, 2)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[12.5px] font-medium text-ink">{model.name}</span>
          {model.openSource && <Badge tone="accent">{t('models.open')}</Badge>}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-faint">
          <span>{model.vendor}</span>
          {model.releaseDate && <span>· {formatDate(model.releaseDate, 'zh')}</span>}
          {model.contextWindow && <span className="num">· {formatContext(model.contextWindow)} ctx</span>}
        </div>
      </div>
      <ArrowUpRight size={13} className="shrink-0 text-faint transition group-hover:text-ink" />
    </a>
  );
}

export function ToolCard({ tool }: { tool: ToolInfo }) {
  const { t, toolCategory } = useI18n();
  return (
    <a href={tool.url} target="_blank" rel="noreferrer noopener" className="panel panel-hover group flex flex-col gap-2.5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[13.5px] font-medium text-ink">{tool.name}</h3>
          <p className="mt-0.5 text-[11px] text-faint">
            {toolCategory(tool.category)}
            {tool.maintainer ? ` · ${tool.maintainer}` : ''}
          </p>
        </div>
        <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-faint transition group-hover:text-ink" />
      </div>
      <p className="text-[12px] leading-relaxed text-muted">{tool.description}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
        {tool.openSource != null && (
          <Badge tone={tool.openSource ? 'accent' : 'default'}>
            {tool.openSource ? t('tools.openSourceYes') : t('tools.openSourceNo')}
          </Badge>
        )}
        {tool.deployment && <Badge>{t(`tools.deployment.${tool.deployment}`)}</Badge>}
        {tool.useCases.slice(0, 2).map((uc) => (
          <span key={uc} className="rounded bg-elevated px-1.5 py-0.5 text-[10px] text-faint">
            {uc}
          </span>
        ))}
      </div>
    </a>
  );
}

export function ModelSpecCell({ value, suffix }: { value: string | number | null; suffix?: string }) {
  const { t } = useI18n();
  if (value == null || value === '') return <span className="text-faint">{t('common.unknown')}</span>;
  return (
    <span className="num text-ink/90">
      {value}
      {suffix}
    </span>
  );
}

export function PriceCell({ input, output }: { input: number | null; output: number | null }) {
  const { t } = useI18n();
  if (input == null && output == null) return <span className="text-faint">{t('common.unknown')}</span>;
  return (
    <span className="num text-[12px] text-ink/90">
      {input != null ? formatPrice(input) : '—'} / {output != null ? formatPrice(output) : '—'}
    </span>
  );
}
