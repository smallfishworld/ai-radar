import clsx from 'clsx';
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { scoreTone } from '../lib/format';

export function cn(...args: Parameters<typeof clsx>): string {
  return clsx(...args);
}

export function Panel({
  children,
  className,
  as: Tag = 'div',
  hover = false,
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'li';
  hover?: boolean;
}) {
  return <Tag className={cn('panel', hover && 'panel-hover', className)}>{children}</Tag>;
}

export function Badge({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'accent' | 'amber' | 'danger' | 'muted';
  className?: string;
}) {
  const tones: Record<string, string> = {
    default: 'border-line text-muted',
    accent: 'border-[color:var(--accent)]/40 text-[color:var(--accent)] bg-[color:var(--accent-dim)]',
    amber: 'border-[color:var(--amber)]/40 text-[color:var(--amber)]',
    danger: 'border-[color:var(--danger)]/40 text-[color:var(--danger)]',
    muted: 'border-transparent bg-elevated text-faint',
  };
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center rounded-md border px-2 text-[11px] font-medium leading-none',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ChipButton({
  active,
  children,
  onClick,
  title,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <button type="button" onClick={onClick} title={title} className={cn('chip', active && 'chip-active')}>
      {children}
    </button>
  );
}

export function Button({
  children,
  onClick,
  variant = 'ghost',
  size = 'md',
  disabled,
  className,
  title,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'ghost' | 'solid' | 'outline';
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
  title?: string;
  type?: 'button' | 'submit';
}) {
  const variants: Record<string, string> = {
    ghost: 'text-muted hover:text-ink hover:bg-elevated border border-transparent',
    solid: 'bg-ink text-bg hover:opacity-90 border border-transparent',
    outline: 'border border-line text-ink hover:bg-elevated',
  };
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-8 px-2.5 text-[12.5px]' : 'h-9 px-3.5 text-[13px]',
        variants[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function ScoreRing({ value, size = 42, caption }: { value: number; size?: number; caption?: string }) {
  const radius = (size - 5) / 2;
  const circumference = 2 * Math.PI * radius;
  const tone = scoreTone(value);
  const color = tone === 'high' ? 'var(--accent)' : tone === 'mid' ? 'var(--amber)' : 'var(--faint)';
  return (
    <div className="flex flex-col items-center gap-1" title={caption}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth={2.5} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={`${(circumference * value) / 100} ${circumference}`}
            style={{ transition: 'stroke-dasharray .6s cubic-bezier(.22,.61,.36,1)' }}
          />
        </svg>
        <span
          className="num absolute inset-0 flex items-center justify-center text-[12px] font-semibold"
          style={{ color }}
        >
          {value}
        </span>
      </div>
      {caption && <span className="text-[10px] uppercase tracking-wide text-faint">{caption}</span>}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-3.5 flex flex-col gap-1.5 sm:mb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4', className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-[12px] leading-relaxed text-muted sm:text-[12.5px]">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-lg', className)} />;
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="panel p-4">
          <Skeleton className="mb-3 h-3 w-24" />
          <Skeleton className="mb-2 h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, hint, icon }: { title?: string; hint?: string; icon?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-elevated text-faint">
        {icon ?? <Inbox size={18} />}
      </div>
      <div>
        <p className="text-[13.5px] font-medium text-ink">{title ?? t('common.empty')}</p>
        <p className="mt-1 text-[12.5px] text-muted">{hint ?? t('common.emptyHint')}</p>
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-[color:var(--danger)]/30 bg-[color:var(--danger)]/10 text-[color:var(--danger)]">
        <AlertTriangle size={18} />
      </div>
      <div>
        <p className="text-[13.5px] font-medium text-ink">{t('common.error')}</p>
        <p className="mt-1 max-w-sm text-[12.5px] text-muted">{message ?? ''}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw size={13} /> {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

export function InlineSpinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-[12px] text-muted">
      <Loader2 size={13} className="animate-spin" />
      {label}
    </div>
  );
}

export function MetaDot() {
  return <span className="text-faint">·</span>;
}
