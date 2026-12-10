import { getLanguageMeta } from '../shared/languages';
import type { ExtensionSettings, OpenAICompatConfig, TextEngine } from '../shared/types';

const MAX_CACHE_SIZE = 3000;
const translationCache = new Map<string, string>();

function setCache(key: string, value: string): void {
  if (translationCache.size >= MAX_CACHE_SIZE) {
    const firstKey = translationCache.keys().next().value;
    if (firstKey) translationCache.delete(firstKey);
  }
  translationCache.set(key, value);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch {
        // continue
      }
    }
    const objStart = trimmed.indexOf('{');
    const objEnd = trimmed.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(trimmed.slice(objStart, objEnd + 1));
      } catch {
        // continue
      }
    }
    const arrStart = trimmed.indexOf('[');
    const arrEnd = trimmed.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      return JSON.parse(trimmed.slice(arrStart, arrEnd + 1));
    }
    throw new Error('模型返回的内容无法解析为 JSON');
  }
}

export function chunkTextsByCharLimit(texts: string[], maxChars: number, maxItems: number): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let charCount = 0;

  for (const text of texts) {
    if (
      current.length > 0 &&
      (charCount + text.length > maxChars || current.length >= maxItems)
    ) {
      chunks.push(current);
      current = [];
      charCount = 0;
    }
    current.push(text);
    charCount += text.length;
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/**
 * Parses JSON response from Google's `translate_a/t?client=gtx` multi-`q` endpoint:
 * - sl=auto & multiple q: [["译文1","en"], ["译文2","en"]]
 * - sl=en   & multiple q: ["译文1", "译文2"]
 * - single q:             ["译文1"] or [["译文1","en"]] or "译文1"
 */
export function parseGoogleBatchResponse(data: unknown, expectedLen: number): string[] | null {
  if (typeof data === 'string' && expectedLen === 1) {
    return [data];
  }
  if (!Array.isArray(data)) return null;

  // Case: single q returned as ["translated", "en"]
  if (
    expectedLen === 1 &&
    data.length === 2 &&
    typeof data[0] === 'string' &&
    typeof data[1] === 'string'
  ) {
    return [data[0]];
  }

  if (data.length !== expectedLen) return null;

  const out: string[] = [];
  for (const item of data) {
    if (typeof item === 'string') {
      out.push(item);
    } else if (Array.isArray(item) && typeof item[0] === 'string') {
      out.push(item[0]);
    } else {
      return null;
    }
  }
  return out;
}

async function fetchWithRateLimitError(url: string, init: RequestInit): Promise<Response> {
  let resp = await fetch(url, init);
  if (resp.status === 429) {
    // One polite retry after brief backoff
    await sleep(1500);
    resp = await fetch(url, init);
  }
  if (resp.status === 429) {
    throw new Error(
      'Google 翻译限流 (429)：当前网络/代理 IP 请求过频，请稍后重试、切换代理节点，或在设置页改用大模型 API'
    );
  }
  if (!resp.ok) {
    throw new Error(`Google 翻译请求失败 (${resp.status})`);
  }
  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'Google 翻译被当前出口 IP 触发验证拦截，请更换代理节点或稍后重试，也可在设置页改用大模型 API'
    );
  }
  return resp;
}

async function googleTranslateMultiQ(
  chunk: string[],
  sl: string,
  tl: string
): Promise<string[] | null> {
  const url = `https://translate.googleapis.com/translate_a/t?client=gtx&sl=${encodeURIComponent(
    sl
  )}&tl=${encodeURIComponent(tl)}`;

  const params = new URLSearchParams();
  for (const item of chunk) {
    params.append('q', item);
  }

  const resp = await fetchWithRateLimitError(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: params.toString(),
  });

  const data = (await resp.json()) as unknown;
  return parseGoogleBatchResponse(data, chunk.length);
}

async function googleTranslateSingle(text: string, sl: string, tl: string): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
    sl
  )}&tl=${encodeURIComponent(tl)}&dt=t`;

  const body = new URLSearchParams({ q: text });
  const resp = await fetchWithRateLimitError(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: body.toString(),
  });

  const data = (await resp.json()) as unknown[];
  const segments = Array.isArray(data[0]) ? (data[0] as unknown[][]) : [];
  return segments.map((seg) => (typeof seg[0] === 'string' ? seg[0] : '')).join('');
}

async function translateBatchGoogle(
  texts: string[],
  sourceLang: string,
  targetLang: string
): Promise<string[]> {
  const sl = getLanguageMeta(sourceLang).googleCode;
  const tl = getLanguageMeta(targetLang).googleCode;

  // Larger chunks => fewer HTTP requests => much less likely to hit Google 429
  const chunks = chunkTextsByCharLimit(texts, 3800, 30);
  const results: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    if (i > 0) {
      await sleep(280);
    }
    const chunk = chunks[i];

    // Primary: native multi-q batch endpoint (1 request for up to 30 strings, zero separator corruption)
    try {
      const batchOut = await googleTranslateMultiQ(chunk, sl, tl);
      if (batchOut && batchOut.length === chunk.length) {
        results.push(...batchOut);
        continue;
      }
    } catch (err) {
      // If it's a clear 429 / IP block, rethrow directly instead of hammering Google further
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('拦截')) {
        throw err;
      }
    }

    // Fallback: single-text endpoint with safe numeric separator (never parallel burst!)
    if (chunk.length === 1) {
      results.push(await googleTranslateSingle(chunk[0], sl, tl));
      continue;
    }

    const SEP = '\n99998888\n';
    const joined = chunk.join(SEP);
    const translatedJoined = await googleTranslateSingle(joined, sl, tl);
    const parts = translatedJoined.split(/\s*99998888\s*/);

    if (parts.length === chunk.length) {
      results.push(...parts.map((p) => p.trim()));
    } else {
      // Sequential fallback with polite spacing so we never trigger 429 bursts
      for (let k = 0; k < chunk.length; k++) {
        if (k > 0) await sleep(220);
        results.push(await googleTranslateSingle(chunk[k], sl, tl));
      }
    }
  }

  return results;
}

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

async function translateBatchLLM(
  texts: string[],
  sourceLang: string,
  targetLang: string,
  config: OpenAICompatConfig
): Promise<string[]> {
  if (!config.apiKey.trim()) {
    throw new Error('请先在设置页填写大模型 API Key');
  }
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const targetMeta = getLanguageMeta(targetLang);
  const sourceHint =
    sourceLang === 'auto' ? 'auto-detected language' : getLanguageMeta(sourceLang).englishName;

  const chunks = chunkTextsByCharLimit(texts, 3000, 15);
  const results: string[] = [];

  for (const chunk of chunks) {
    const endpoint = `${baseUrl}/chat/completions`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              `You are an expert cross-border e-commerce translator. Translate each string from ${sourceHint} to ${targetMeta.englishName} (${targetMeta.label}). ` +
              `Preserve SKU codes, model numbers, dimensions, units, brand names, and currency symbols accurately. ` +
              `Return ONLY a valid JSON object with the exact shape {"translations": ["..."]} whose array length MUST equal the input array length.`,
          },
          {
            role: 'user',
            content: JSON.stringify({ texts: chunk }),
          },
        ],
      }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`大模型翻译失败 (${resp.status}): ${errBody.slice(0, 180)}`);
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? '';
    const parsed = extractJsonFromText(content) as
      | { translations?: unknown[] }
      | unknown[];

    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.translations)
        ? parsed.translations
        : null;

    if (!arr || arr.length !== chunk.length) {
      throw new Error('大模型返回的翻译条数与原文不匹配，请重试或更换模型');
    }

    results.push(...arr.map((item, idx) => (typeof item === 'string' ? item : chunk[idx])));
  }

  return results;
}

export async function translateTexts(
  texts: string[],
  settings: ExtensionSettings,
  overrides?: {
    sourceLang?: string;
    targetLang?: string;
    engine?: TextEngine;
  }
): Promise<string[]> {
  if (texts.length === 0) return [];

  const sourceLang = overrides?.sourceLang ?? settings.sourceLang;
  const targetLang = overrides?.targetLang ?? settings.targetLang;
  const engine = overrides?.engine ?? settings.textEngine;

  const output = new Array<string>(texts.length);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];

  for (let i = 0; i < texts.length; i++) {
    const raw = texts[i];
    if (!raw.trim()) {
      output[i] = raw;
      continue;
    }
    const cacheKey = `${engine}|${sourceLang}|${targetLang}|${raw}`;
    const cached = translationCache.get(cacheKey);
    if (cached !== undefined) {
      output[i] = cached;
    } else {
      missingIndices.push(i);
      missingTexts.push(raw);
    }
  }

  if (missingTexts.length === 0) {
    return output;
  }

  const translated =
    engine === 'llm'
      ? await translateBatchLLM(missingTexts, sourceLang, targetLang, settings.llmConfig)
      : await translateBatchGoogle(missingTexts, sourceLang, targetLang);

  for (let j = 0; j < missingIndices.length; j++) {
    const idx = missingIndices[j];
    const resultText = translated[j] ?? texts[idx];
    output[idx] = resultText;
    const cacheKey = `${engine}|${sourceLang}|${targetLang}|${texts[idx]}`;
    setCache(cacheKey, resultText);
  }

  return output;
}
