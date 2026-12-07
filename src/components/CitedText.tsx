import type { ReportBasisItem } from '../types';

/**
 * 将包含 `[1]`、`[2]` 引用角标的综述文本渲染为可点击来源角标。
 */
export function CitedText({
  text,
  basis,
  onSelectId,
  className = '',
}: {
  text: string;
  basis?: ReportBasisItem[];
  onSelectId?: (id: string) => void;
  className?: string;
}) {
  if (!basis?.length) {
    return <p className={`whitespace-pre-line ${className}`}>{text}</p>;
  }

  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className={`whitespace-pre-line ${className}`}>
      {parts.map((part, idx) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (!match) return <span key={idx}>{part}</span>;
        const num = Number(match[1]);
        const ref = basis[num - 1];
        if (!ref) return <span key={idx}>{part}</span>;

        if (ref.id && onSelectId) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectId(ref.id!)}
              title={`${ref.title} (${ref.source})`}
              className="mx-0.5 inline-flex items-center rounded bg-[color:var(--accent-dim)] px-1 py-[1px] align-baseline font-mono text-[10.5px] font-medium text-[color:var(--accent)] transition hover:underline"
            >
              [{num}]
            </button>
          );
        }

        return (
          <a
            key={idx}
            href={ref.url}
            target="_blank"
            rel="noreferrer noopener"
            title={`${ref.title} (${ref.source})`}
            className="mx-0.5 inline-flex items-center rounded bg-[color:var(--accent-dim)] px-1 py-[1px] align-baseline font-mono text-[10.5px] font-medium text-[color:var(--accent)] transition hover:underline"
          >
            [{num}]
          </a>
        );
      })}
    </p>
  );
}
