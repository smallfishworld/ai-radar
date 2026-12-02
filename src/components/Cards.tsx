import { ArrowUpRight, GitFork, Star, TrendingUp } from 'lucide-react';
import type { ModelInfo, Repo, ToolInfo } from '../types';
import { useI18n } from '../lib/i18n';
import { formatContext, formatDate, formatNumber, formatPrice, relativeTime, shortGrowth } from '../lib/format';
import { Badge } from './ui';

const ACTIVITY_TONE: Record<string, string> = {
  'very-active': 'text-[color:var(--accent)]',
  active: 'text-[color:var(--accent)]/80',
  moderate: 'text-muted',
  quiet: 'text-faint',
  unknown: 'text-faint',
};

export function RepoCard({ repo, compact = false }: { repo: Repo; compact?: boolean }) {
  const { t, lang } = useI18n();
  const growth = repo.growthWeek ?? repo.growthDay;
  return (
    <a
      href={repo.url}
      target="_blank"
      rel="noreferrer noopener"
      className="panel panel-hover group flex flex-col gap-2.5 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[13.5px] font-medium text-ink">{repo.fullName}</h3>
          <p className={`mt-1 text-[12px] leading-relaxed text-muted ${compact ? 'line-clamp-2' : 'line-clamp-3'}`}>
            {repo.description || '—'}
          </p>
        </div>
        <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-faint transition group-hover:text-ink" />
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted">
        <span className="num inline-flex items-center gap-1">
          <Star size={11} className="text-faint" /> {formatNumber(repo.stars)}
        </span>
        <span className="num inline-flex items-center gap-1">
          <GitFork size={11} className="text-faint" /> {formatNumber(repo.forks)}
        </span>
        {repo.language && (
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--faint)]" />
            {repo.language}
          </span>
        )}
        {repo.license && <span className="text-faint">{repo.license}</span>}
        <span className={`ml-auto inline-flex items-center gap-1 ${ACTIVITY_TONE[repo.activity]}`}>
          <span className="h-1 w-1 rounded-full bg-current" />
          {repo.pushedAt ? relativeTime(repo.pushedAt, lang) : t('common.unknown')}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
        {growth != null ? (
          <span className="num inline-flex items-center gap-1 text-[11.5px] text-[color:var(--accent)]">
            <TrendingUp size={12} /> {shortGrowth(repo.growthWeek ?? repo.growthDay)}
            <span className="text-faint">{repo.growthWeek != null ? t('repos.growthWeek') : t('repos.growthDay')}</span>
          </span>
        ) : (
          <span className="text-[11px] text-faint">{t('repos.noGrowth')}</span>
        )}
        <div className="flex gap-1">
          {repo.topics.slice(0, 2).map((topic) => (
            <span key={topic} className="rounded bg-elevated px-1.5 py-0.5 text-[10px] text-faint">
              {topic}
            </span>
          ))}
        </div>
      </div>
    </a>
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
