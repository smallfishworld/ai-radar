import { useCallback, useEffect, useRef, useState } from 'react';

export interface ApiErrorShape {
  code: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code = 'API_ERROR',
    readonly status = 0,
  ) {
    super(message);
  }
}

export async function fetchApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { signal, headers: { accept: 'application/json' } });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError('网络请求失败，请检查连接后重试', 'NETWORK_ERROR');
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // 非 JSON 响应
  }
  const body = payload as { ok?: boolean; data?: T; error?: ApiErrorShape } | null;
  if (!response.ok || !body?.ok) {
    throw new ApiError(body?.error?.message ?? `请求失败（${response.status}）`, body?.error?.code ?? 'HTTP_ERROR', response.status);
  }
  return body.data as T;
}

interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
}

export function useApi<T>(path: string | null, options: { pollMs?: number } = {}): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [tick, setTick] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchApi<T>(path, controller.signal)
      .then((result) => {
        if (!mounted.current || controller.signal.aborted) return;
        setData(result);
        setError(null);
      })
      .catch((err: ApiError) => {
        if (!mounted.current || controller.signal.aborted) return;
        setError(err instanceof ApiError ? err : new ApiError(String(err)));
      })
      .finally(() => {
        if (!mounted.current || controller.signal.aborted) return;
        setLoading(false);
      });

    return () => controller.abort();
  }, [path, tick]);

  useEffect(() => {
    if (!options.pollMs || !path) return;
    const id = setInterval(() => setTick((t) => t + 1), options.pollMs);
    return () => clearInterval(id);
  }, [options.pollMs, path]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export async function postApi<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = (await response.json().catch(() => null)) as
    | { ok?: boolean; data?: T; error?: ApiErrorShape }
    | null;
  if (!response.ok || !payload?.ok) {
    throw new ApiError(payload?.error?.message ?? '操作失败', payload?.error?.code ?? 'HTTP_ERROR', response.status);
  }
  return payload.data as T;
}
