import { translateTextsChromeLocal } from '../shared/chromeLocalTranslator';
import { getLanguageMeta } from '../shared/languages';
import type { BaiduTranslateConfig, ExtensionSettings, TextEngine } from '../shared/types';
import { md5 } from './md5';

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
    await sleep(1500);
    resp = await fetch(url, init);
  }
  if (resp.status === 429) {
    throw new Error(
      'Google 翻译限流 (429)：当前网络/代理 IP 请求过频，请稍后重试、切换代理节点，或改用 Chrome 本地离线翻译 / 百度翻译'
    );
  }
  if (!resp.ok) {
    throw new Error(`Google 翻译请求失败 (${resp.status})`);
  }
  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'Google 翻译被当前出口 IP 触发验证拦截，请更换代理节点或改用 Chrome 本地离线翻译 / 百度翻译'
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

  const chunks = chunkTextsByCharLimit(texts, 3800, 30);
  const results: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    if (i > 0) {
      await sleep(280);
    }
    const chunk = chunks[i];

    try {
      const batchOut = await googleTranslateMultiQ(chunk, sl, tl);
      if (batchOut && batchOut.length === chunk.length) {
        results.push(...batchOut);
        continue;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('拦截')) {
        throw err;
      }
    }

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
      for (let k = 0; k < chunk.length; k++) {
        if (k > 0) await sleep(220);
        results.push(await googleTranslateSingle(chunk[k], sl, tl));
      }
    }
  }

  return results;
}

const BAIDU_ERROR_MAP: Record<string, string> = {
  '52001': '百度翻译请求超时，请重试',
  '52002': '百度翻译系统错误，请稍后重试',
  '52003': '未授权用户：请检查百度翻译 APP ID 是否填写正确',
  '54000': '必填参数为空，请检查配置',
  '54001': '签名错误：请检查百度翻译密钥 (Secret Key) 是否填写正确',
  '54003': '百度翻译触发频率限制 (QPS)，请稍等 1 秒重试',
  '54004': '百度翻译账户余额不足或本月免费额度已用完',
  '54005': '单次请求文本过长',
  '58000': '客户端 IP 非法：请在百度翻译控制台关闭 IP 白名单限制',
  '58001': '目标语言方向不支持',
  '58002': '百度翻译服务当前已关闭，请在控制台开启通用翻译 API',
};

async function callBaiduOnce(
  joinedQuery: string,
  from: string,
  to: string,
  config: BaiduTranslateConfig
): Promise<Array<{ src?: string; dst?: string }>> {
  const appid = config.appId.trim();
  const secret = config.secretKey.trim();
  const salt = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const sign = md5(appid + joinedQuery + salt + secret);

  const body = new URLSearchParams({
    q: joinedQuery,
    from,
    to,
    appid,
    salt,
    sign,
  });

  const resp = await fetch('https://fanyi-api.baidu.com/api/trans/vip/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: body.toString(),
  });

  if (!resp.ok) {
    throw new Error(`百度翻译 HTTP 请求失败 (${resp.status})`);
  }

  const data = (await resp.json()) as {
    error_code?: string;
    error_msg?: string;
    trans_result?: Array<{ src?: string; dst?: string }>;
  };

  if (data.error_code && data.error_code !== '52000') {
    const err = new Error(
      BAIDU_ERROR_MAP[data.error_code] ||
        `百度翻译错误 (${data.error_code}): ${data.error_msg || '未知错误'}`
    ) as Error & { baiduCode?: string };
    err.baiduCode = data.error_code;
    throw err;
  }

  return data.trans_result ?? [];
}

async function translateBatchBaidu(
  texts: string[],
  sourceLang: string,
  targetLang: string,
  config: BaiduTranslateConfig
): Promise<string[]> {
  if (!config.appId.trim() || !config.secretKey.trim()) {
    throw new Error('请先在设置页填写百度翻译的 APP ID 和密钥');
  }

  const from = getLanguageMeta(sourceLang).baiduCode;
  const to = getLanguageMeta(targetLang).baiduCode;

  const sanitized = texts.map((t) => t.replace(/\r?\n+/g, ' ').trim());
  const chunks = chunkTextsByCharLimit(sanitized, 1800, 20);
  const results: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    if (i > 0) {
      await sleep(1050);
    }
    const chunk = chunks[i];
    const query = chunk.join('\n');

    let transResult: Array<{ src?: string; dst?: string }>;
    try {
      transResult = await callBaiduOnce(query, from, to, config);
    } catch (err) {
      const baiduCode = (err as { baiduCode?: string }).baiduCode;
      if (baiduCode === '54003') {
        await sleep(1200);
        transResult = await callBaiduOnce(query, from, to, config);
      } else {
        throw err;
      }
    }

    if (transResult.length === chunk.length) {
      results.push(...transResult.map((item, idx) => item.dst ?? chunk[idx]));
    } else if (chunk.length === 1) {
      results.push(transResult.map((r) => r.dst || '').join(' ').trim() || chunk[0]);
    } else {
      for (let k = 0; k < chunk.length; k++) {
        results.push(transResult[k]?.dst ?? chunk[k]);
      }
    }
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

  let translated: string[];
  if (engine === 'baidu') {
    translated = await translateBatchBaidu(
      missingTexts,
      sourceLang,
      targetLang,
      settings.baiduConfig
    );
  } else if (engine === 'chrome-local') {
    translated = await translateTextsChromeLocal(missingTexts, sourceLang, targetLang);
  } else {
    translated = await translateBatchGoogle(missingTexts, sourceLang, targetLang);
  }

  for (let j = 0; j < missingIndices.length; j++) {
    const idx = missingIndices[j];
    const resultText = translated[j] ?? texts[idx];
    output[idx] = resultText;
    const cacheKey = `${engine}|${sourceLang}|${targetLang}|${texts[idx]}`;
    setCache(cacheKey, resultText);
  }

  return output;
}
