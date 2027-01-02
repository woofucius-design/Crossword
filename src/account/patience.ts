/** A stalled connection has to fail, or it would hold up logging out. */
const TIMEOUT = 12_000;
export const fetchWithTimeout: typeof fetch = (input, init) => {
  const stop = new AbortController();
  const id = setTimeout(() => stop.abort(), TIMEOUT);
  init?.signal?.addEventListener('abort', () => stop.abort());
  return fetch(input, { ...init, signal: stop.signal }).finally(() => clearTimeout(id));
};
