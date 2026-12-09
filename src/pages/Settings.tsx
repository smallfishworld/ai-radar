import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  Check,
  ChevronDown,
  Copy,
  FileCode2,
  KeyRound,
  Lock,
  Rss,
  Settings2,
} from 'lucide-react';
import { useState } from 'react';
import type { SourceHealth } from '../types';
import { staticUrl, useApi } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { relativeTime } from '../lib/format';
import { Badge, ChipButton, ErrorState, LoadingBlock, Panel, SectionHeader } from '../components/ui';

interface SourcesResponse {
  sources: SourceHealth[];
  analysisMode: 'api' | 'task' | 'aggregate';
  aiEnabled: boolean;
  aiModel: string | null;
  updatedAt: string;
}

const REPO_URL = 'https://github.com/smallfishworld/ai-radar';

const PROVIDERS: Record<
  string,
  { model: string; baseUrl: string; tokenField: string; note: string }
> = {
  OpenAI: {
    model: 'gpt-4.1-mini',
    baseUrl: 'https://api.openai.com/v1',
    tokenField: 'max_completion_tokens',
    note: 'OpenAI 官方 Chat Completions 兼容接口',
  },
  Gemini: {
    model: 'gemini-2.5-flash',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    tokenField: 'max_tokens',
    note: 'Google AI Studio OpenAI 兼容端点',
  },
  DeepSeek: {
    model: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com/v1',
    tokenField: 'max_tokens',
    note: '高性价比中文与代码分析模型',
  },
  'Z.ai GLM': {
    model: 'glm-4.5-air',
    baseUrl: 'https://api.z.ai/api/paas/v4',
    tokenField: 'max_tokens',
    note: '智谱 Z.ai 通用 API',
  },
};

export function Settings() {
  const { t, lang } = useI18n();
  const { data, loading, error, reload } = useApi<SourcesResponse>('/api/sources');
  const [provider, setProvider] = useState<string>('OpenAI');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);

  const preset = PROVIDERS[provider];
  const rssHref = staticUrl('feed.xml');
  const llmsHref = staticUrl('llms.txt');
  const queueHref = staticUrl('data/analysis-queue.json');

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="mx-auto max-w-[1240px] px-3.5 py-6 sm:px-4 sm:py-8 lg:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div>
          <h1 className="flex items-center gap-2 text-[21px] font-semibold tracking-[-0.03em] text-ink sm:text-[24px]">
            <Settings2 size={19} className="text-[color:var(--accent)] sm:h-5 sm:w-5" />
            {t('settings.title')}
          </h1>
          <p className="mt-1.5 text-[12.5px] text-muted">{t('settings.subtitle')}</p>
        </div>
        {data && (
          <div className="flex items-center gap-2 text-[11.5px] text-faint">
            <Badge tone={data.aiEnabled ? 'accent' : 'default'}>
              {data.analysisMode === 'api'
                ? 'API MODE'
                : data.analysisMode === 'task'
                  ? 'CLOUD TASK'
                  : 'RULES'}
            </Badge>
            <span>
              {t('common.updatedShort')} {relativeTime(data.updatedAt, lang)}
            </span>
          </div>
        )}
      </header>

      {/* Public RSS, llms.txt & JSON Endpoints (Visitor-facing) */}
      <Panel className="p-5">
        <SectionHeader
          title={t('settings.feedsTitle')}
          subtitle={t('settings.feedsSubtitle')}
          action={<Rss size={15} className="text-[color:var(--accent)]" />}
        />
        <div className="grid gap-3 md:grid-cols-3 text-[12px]">
          {[
            { key: 'rss', icon: <Rss size={13} />, label: 'RSS 2.0 Feed', href: rssHref, desc: t('settings.rssDesc') },
            { key: 'llms', icon: <FileCode2 size={13} />, label: 'llms.txt (AI Agent)', href: llmsHref, desc: t('settings.llmsDesc') },
            { key: 'json', icon: <Activity size={13} />, label: 'latest.json (JSON API)', href: staticUrl('data/latest.json'), desc: t('settings.jsonDesc') },
          ].map((ep) => (
            <div key={ep.key} className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-elevated/40 p-3.5">
              <div>
                <a
                  href={ep.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-[color:var(--accent)]"
                >
                  {ep.icon} {ep.label} <ArrowUpRight size={11} />
                </a>
                <p className="mt-1 text-[11px] leading-relaxed text-faint">{ep.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText(ep.key, new URL(ep.href, window.location.origin).href)}
                className="chip self-start"
              >
                {copiedKey === ep.key ? <Check size={11} /> : <Copy size={11} />}
                {copiedKey === ep.key ? t('common.copied') : t('common.copy')}
              </button>
            </div>
          ))}
        </div>
      </Panel>

      {/* Full Source Health Table (Visitor-facing) */}
      <section className="mt-7">
        <SectionHeader
          title={t('settings.healthTitle')}
          subtitle={
            data
              ? `${data.sources.filter((s) => s.status === 'ok').length}/${data.sources.length} ${t('home.stats.healthy')}`
              : undefined
          }
        />
        {error && !data ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock rows={4} />
        ) : (
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-line sm:hidden">
              {(data?.sources ?? []).map((s) => (
                <li key={s.id} className="px-3.5 py-3 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-ink">{s.name}</span>
                    <Badge tone={s.status === 'ok' ? 'accent' : s.status === 'degraded' ? 'amber' : 'danger'}>
                      {s.status}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                    <span className="font-mono">{s.kind}</span>
                    <span className="num text-muted">{s.itemsLastRun > 0 ? `+${s.itemsLastRun}` : '0'} items</span>
                    {s.latencyMs != null && <span className="num">{s.latencyMs}ms</span>}
                    <span className="ml-auto num">{s.lastRunAt ? relativeTime(s.lastRunAt, lang) : '—'}</span>
                  </div>
                  {s.lastError && <div className="mt-1 truncate text-[10.5px] text-[color:var(--danger)]">{s.lastError}</div>}
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] text-left text-[12px]">
                <thead>
                  <tr className="border-b border-line text-[10.5px] uppercase tracking-[0.06em] text-faint">
                    <th className="px-4 py-2.5 font-normal">{t('common.source')}</th>
                    <th className="px-4 py-2.5 font-normal">Status</th>
                    <th className="px-4 py-2.5 font-normal">Kind</th>
                    <th className="px-4 py-2.5 font-normal text-right">Items</th>
                    <th className="px-4 py-2.5 font-normal text-right">Latency</th>
                    <th className="px-4 py-2.5 font-normal text-right">{t('home.lastRun')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(data?.sources ?? []).map((s) => (
                    <tr key={s.id} className="transition hover:bg-elevated/50">
                      <td className="px-4 py-2.5 font-medium text-ink">
                        <div>{s.name}</div>
                        {s.lastError && <div className="mt-0.5 max-w-[320px] truncate text-[10.5px] text-[color:var(--danger)]">{s.lastError}</div>}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={s.status === 'ok' ? 'accent' : s.status === 'degraded' ? 'amber' : 'danger'}>
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-faint">{s.kind}</td>
                      <td className="num px-4 py-2.5 text-right text-muted">
                        {s.itemsLastRun > 0 ? `+${s.itemsLastRun}` : '0'}
                      </td>
                      <td className="num px-4 py-2.5 text-right text-faint">
                        {s.latencyMs != null ? `${s.latencyMs}ms` : '—'}
                      </td>
                      <td className="num px-4 py-2.5 text-right text-faint">
                        {s.lastRunAt ? relativeTime(s.lastRunAt, lang) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </section>

      {/* Collapsible Admin-only Configuration Reference */}
      <section className="mt-8">
        <Panel className="overflow-hidden">
          <button
            type="button"
            onClick={() => setAdminOpen((v) => !v)}
            aria-expanded={adminOpen}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-elevated/40"
          >
            <div className="flex items-center gap-2.5">
              <Lock size={15} className="text-faint" />
              <div>
                <div className="text-[13.5px] font-medium text-ink">{t('settings.adminToggle')}</div>
                <div className="mt-0.5 text-[11.5px] text-faint">{t('settings.adminHint')}</div>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`shrink-0 text-faint transition-transform ${adminOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {adminOpen && (
            <div className="grid gap-4 border-t border-line p-5 lg:grid-cols-3">
              {/* Current Analysis Mode */}
              <div className="rounded-xl border border-line bg-elevated/30 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-[13px] font-medium text-ink">{t('settings.modeTitle')}</h2>
                  <Bot size={14} className="text-faint" />
                </div>
                <p className="text-[12px] leading-relaxed text-muted">{t('settings.modeDesc')}</p>
                <div className="mt-3 space-y-1.5 rounded-lg border border-line bg-bg/60 p-2.5 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-faint">{t('settings.activeModel')}</span>
                    <span className="font-mono text-ink">{data?.aiModel ?? t('common.notAvailable')}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-faint">{t('settings.queueUrl')}</span>
                    <a
                      href={queueHref}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[color:var(--accent)] hover:underline"
                    >
                      analysis-queue.json <ArrowUpRight size={11} />
                    </a>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <a
                    href={`${REPO_URL}/actions/workflows/update.yml`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="chip hover:border-[color:var(--accent)]/50"
                  >
                    Actions Workflow <ArrowUpRight size={11} />
                  </a>
                  <a
                    href={`${REPO_URL}/blob/main/docs/cloud-analysis.md`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="chip hover:border-[color:var(--accent)]/50"
                  >
                    {t('settings.cloudGuide')} <ArrowUpRight size={11} />
                  </a>
                </div>
              </div>

              {/* Optional Model API Configuration */}
              <div className="rounded-xl border border-line bg-elevated/30 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-[13px] font-medium text-ink">{t('settings.apiTitle')}</h2>
                  <KeyRound size={14} className="text-faint" />
                </div>
                <div className="mb-2.5 flex flex-wrap gap-1">
                  {Object.keys(PROVIDERS).map((name) => (
                    <ChipButton key={name} active={provider === name} onClick={() => setProvider(name)}>
                      {name}
                    </ChipButton>
                  ))}
                </div>
                <dl className="space-y-1.5 rounded-lg border border-line bg-bg/60 p-2.5 font-mono text-[11px]">
                  {[
                    ['AI_MODEL', preset.model],
                    ['AI_API_BASE_URL', preset.baseUrl],
                    ['AI_TOKEN_FIELD', preset.tokenField],
                    ['AI_ANALYSIS_MODE', 'api'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <dt className="text-faint">{k}</dt>
                      <dd className="flex items-center gap-1 truncate text-ink">
                        <span className="truncate">{v}</span>
                        <button
                          type="button"
                          onClick={() => copyText(k, v)}
                          className="text-faint hover:text-ink"
                          aria-label={`Copy ${k}`}
                        >
                          {copiedKey === k ? <Check size={11} className="text-[color:var(--accent)]" /> : <Copy size={11} />}
                        </button>
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-[11px] text-faint">{t('settings.secretHint')}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <a
                    href={`${REPO_URL}/settings/secrets/actions/new`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="chip hover:border-[color:var(--accent)]/50"
                  >
                    {t('settings.openSecrets')} <ArrowUpRight size={11} />
                  </a>
                  <a
                    href={`${REPO_URL}/settings/variables/actions`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="chip hover:border-[color:var(--accent)]/50"
                  >
                    {t('settings.openVariables')} <ArrowUpRight size={11} />
                  </a>
                </div>
              </div>

              {/* Webhook Notifications */}
              <div className="rounded-xl border border-line bg-elevated/30 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-[13px] font-medium text-ink">{t('settings.notifyTitle')}</h2>
                  <Bell size={14} className="text-faint" />
                </div>
                <p className="text-[12px] leading-relaxed text-muted">{t('settings.notifyDesc')}</p>
                <div className="mt-3 grid grid-cols-1 gap-1.5 font-mono text-[10.5px] text-muted">
                  {[
                    'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID',
                    'FEISHU_WEBHOOK_URL',
                    'DINGTALK_WEBHOOK_URL',
                    'SLACK_WEBHOOK_URL',
                    'RADAR_WEBHOOK_URL',
                  ].map((env) => (
                    <div key={env} className="truncate rounded-md border border-line bg-bg/60 px-2.5 py-1">
                      {env}
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-faint">{t('settings.notifyThreshold')}</p>
              </div>
            </div>
          )}
        </Panel>
      </section>
    </div>
  );
}
