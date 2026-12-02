// Never throws: callers decide whether null means fail open (rate limit) or closed (AI budget).
export async function redis(
  commands: (string | number)[][],
): Promise<unknown[] | null> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(1000),
    });
    if (!res.ok) return null;
    const items: { result?: unknown; error?: string }[] = await res.json();
    if (items.some((i) => i.error)) return null;
    return items.map((i) => i.result);
  } catch {
    return null;
  }
}
