import { env } from 'cloudflare:workers';
import { validateSearch } from '@/lib/research';
import type { SearchResponse } from '@/lib/research';
import { searchProviders } from '@/lib/providers';
import type { ApiConfig } from '@/lib/providers';
// Bounded per-isolate cache and admission control. This is not a global quota.
const cache = new Map<string, { expires: number; value: SearchResponse }>();
const pending = new Map<string, Promise<SearchResponse>>();
let nextRequestAt = 0;
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(status === 429 ? { 'Retry-After': '2' } : {}),
    },
  });
export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return reply({ error: '请使用 JSON 检索请求。' }, 415);
  let input;
  try {
    // Check bytes while streaming: Content-Length is not trusted.
    const reader = request.body?.getReader();
    if (!reader) return reply({ error: '请输入检索词。' }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24576) {
        await reader.cancel();
        return reply({ error: '请求过大。' }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.length;
    }
    input = validateSearch(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (e) {
    return reply(
      {
        error:
          e instanceof Error && !(e instanceof SyntaxError)
            ? e.message
            : '检索请求格式不正确。',
      },
      400,
    );
  }
  const key = JSON.stringify(input);
  const now = Date.now();
  for (const [k, v] of cache) if (v.expires < now) cache.delete(k);
  const cached = cache.get(key);
  if (cached) return reply(cached.value);
  if (pending.has(key)) return reply(await pending.get(key));
  if (now < nextRequestAt || pending.size >= 4)
    return reply({ error: '检索服务繁忙，请等待两秒后重试。' }, 429);
  nextRequestAt = now + 1100;
  const cfg = env as unknown as ApiConfig;
  const task = searchProviders(input, {
    OPENALEX_API_KEY: cfg.OPENALEX_API_KEY,
    CROSSREF_MAILTO: cfg.CROSSREF_MAILTO,
    S2_API_KEY: cfg.S2_API_KEY,
  });
  pending.set(key, task);
  try {
    const result = await task;
    const ttl = result.reports.every((r) => r.status === 'ok') ? 300000 : 15000;
    while (
      cache.size &&
      (cache.size >= 24 ||
        [...cache.values()].reduce((n, c) => n + c.value.records.length, 0) +
          result.records.length >
          4000)
    )
      cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + ttl, value: result });
    return reply(result);
  } finally {
    pending.delete(key);
  }
}
