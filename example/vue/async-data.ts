import { buildDummyUsersUrl, toPersonRows, type DummyUsersResponse } from '../src/data/dummyUsers';

export async function loadRemotePeople(offset: number, limit: number, signal: AbortSignal) {
  const response = await fetch(buildDummyUsersUrl(offset, limit), { signal });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  const result = await response.json() as DummyUsersResponse;
  return { rows: toPersonRows(result), total: result.total };
}

export function waitForExample(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = window.setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export const wasAborted = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
