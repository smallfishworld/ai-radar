import { config } from './config';
import { isRunning, runCollection } from './pipeline/run';
import { store } from './store';

let timer: NodeJS.Timeout | null = null;
let bootTimer: NodeJS.Timeout | null = null;

const OFFSET_MS = config.collect.utcOffsetHours * 3_600_000;

/** 固定按 Asia/Shanghai（UTC+8，无夏令时）计算本地日期与小时。 */
export function localDate(at: Date = new Date()): string {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

export function localHour(at: Date = new Date()): number {
  return new Date(at.getTime() + OFFSET_MS).getUTCHours();
}

/** 下一次计划采集时间（ISO）：今天的目标时刻已过则顺延到明天。 */
export function nextRunAt(now: Date = new Date()): string {
  const local = new Date(now.getTime() + OFFSET_MS);
  const target = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), config.collect.hour, 0, 0),
  );
  if (target.getTime() <= local.getTime()) target.setUTCDate(target.getUTCDate() + 1);
  return new Date(target.getTime() - OFFSET_MS).toISOString();
}

/**
 * 每日一次的采集判定：
 * - 从未采集 → 立即采集；
 * - 当天已采集 → 不再重复；
 * - 已过计划时刻但当天未采集（例如实例休眠后唤醒）→ 补跑。
 */
export function dueNow(now: Date = new Date()): { due: boolean; reason: string } {
  const last = store.get().meta.lastRunAt;
  if (!last) return { due: true, reason: 'never-ran' };
  if (localDate(new Date(last)) === localDate(now)) return { due: false, reason: 'already-ran-today' };
  if (localHour(now) < config.collect.hour) return { due: false, reason: 'before-scheduled-hour' };
  return { due: true, reason: 'daily-catch-up' };
}

export function schedulerInfo() {
  const check = dueNow();
  return {
    mode: 'daily' as const,
    hour: config.collect.hour,
    timezone: config.collect.timezone,
    nextRunAt: nextRunAt(),
    lastRunAt: store.get().meta.lastRunAt,
    status: isRunning() ? ('running' as const) : ('idle' as const),
    reason: check.reason,
  };
}

async function tick(reason: 'boot' | 'schedule'): Promise<void> {
  if (isRunning()) return;
  const check = dueNow();
  if (!check.due) return;
  try {
    await runCollection(reason);
  } catch (error) {
    console.error('[scheduler] run failed:', (error as Error).message);
    store.mutate((s) => {
      s.meta.lastRunStatus = 'failed';
    });
    await store.persist();
  }
}

/**
 * 进程内每日调度：启动时先判断是否需要补跑，之后按轮询间隔检查。
 * 平台在实例休眠期间不会执行定时器，唤醒后由轮询完成当天补采。
 */
export function startScheduler(): void {
  bootTimer = setTimeout(() => {
    void tick('boot');
  }, 5000);

  timer = setInterval(() => {
    void tick('schedule');
  }, config.collect.pollMinutes * 60_000);

  const info = schedulerInfo();
  console.log(
    `[scheduler] daily mode: hour=${info.hour} ${info.timezone}, next=${info.nextRunAt}, ai=${config.ai.enabled ? 'on' : 'off'}`,
  );
}

export function stopScheduler(): void {
  if (timer) clearInterval(timer);
  if (bootTimer) clearTimeout(bootTimer);
  timer = null;
  bootTimer = null;
}

export function triggerManualRun(): Promise<unknown> {
  return runCollection('manual');
}