export async function fetchCombatJson<T>(url: string, expectedSha?: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const bytes = await res.arrayBuffer();
  if (expectedSha) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const actual = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
    if (actual !== expectedSha) throw new Error('SHA-256 mismatch for ' + url);
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

