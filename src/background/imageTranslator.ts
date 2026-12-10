import { getLanguageMeta } from '../shared/languages';
import type {
  BoundingBox,
  ExtensionSettings,
  ImageEngine,
  ImageTextBlock,
  ImageTranslationResult,
} from '../shared/types';
import { fetchImageAsDataUrl } from './imageFetcher';
import { extractJsonFromText, normalizeBaseUrl, translateTexts } from './textTranslator';

const MAX_IMAGE_CACHE = 80;
const imageCache = new Map<string, ImageTranslationResult>();

function setImageCache(key: string, value: ImageTranslationResult): void {
  if (imageCache.size >= MAX_IMAGE_CACHE) {
    const first = imageCache.keys().next().value;
    if (first) imageCache.delete(first);
  }
  imageCache.set(key, value);
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.round(Math.max(0, Math.min(1, v)) * 1e6) / 1e6;
}

/**
 * Supports either:
 * - [ymin, xmin, ymax, xmax] in 0..1000 scale (Gemini / Qwen-VL convention) or 0..1 scale
 * - { x, y, w, h } in 0..1 or 0..1000 scale
 */
export function normalizeBbox(raw: unknown): BoundingBox | undefined {
  if (Array.isArray(raw) && raw.length === 4 && raw.every((n) => typeof n === 'number')) {
    const [a, b, c, d] = raw as [number, number, number, number];
    const maxVal = Math.max(a, b, c, d);
    const scale = maxVal > 1.5 ? 1000 : 1;
    const ymin = clamp01(a / scale);
    const xmin = clamp01(b / scale);
    const ymax = clamp01(c / scale);
    const xmax = clamp01(d / scale);
    const w = clamp01(xmax - xmin);
    const h = clamp01(ymax - ymin);
    if (w > 0.005 && h > 0.005) {
      return { x: xmin, y: ymin, w, h };
    }
    return undefined;
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (
      typeof obj.x === 'number' &&
      typeof obj.y === 'number' &&
      typeof obj.w === 'number' &&
      typeof obj.h === 'number'
    ) {
      const maxVal = Math.max(obj.x, obj.y, obj.w, obj.h);
      const scale = maxVal > 1.5 ? 1000 : 1;
      const x = clamp01(obj.x / scale);
      const y = clamp01(obj.y / scale);
      const w = clamp01(obj.w / scale);
      const h = clamp01(obj.h / scale);
      if (w > 0.005 && h > 0.005) {
        return { x, y, w, h };
      }
    }
  }

  return undefined;
}

export function parseVlmJsonResponse(rawText: string): {
  summary?: string;
  blocks: ImageTextBlock[];
} {
  const parsed = extractJsonFromText(rawText) as {
    summary?: unknown;
    items?: unknown[];
    blocks?: unknown[];
  };

  const rawItems = Array.isArray(parsed?.items)
    ? parsed.items
    : Array.isArray(parsed?.blocks)
      ? parsed.blocks
      : [];

  const blocks: ImageTextBlock[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const original = typeof item.original === 'string' ? item.original.trim() : '';
    const translated = typeof item.translated === 'string' ? item.translated.trim() : '';
    if (!original && !translated) continue;

    blocks.push({
      original: original || translated,
      translated: translated || original,
      category: typeof item.category === 'string' ? item.category.trim() : undefined,
      bbox: normalizeBbox(item.bbox),
    });
  }

  return {
    summary: typeof parsed?.summary === 'string' ? parsed.summary.trim() : undefined,
    blocks,
  };
}

export interface OcrSpaceWord {
  WordText?: string;
  Left?: number;
  Top?: number;
  Height?: number;
  Width?: number;
}

export interface OcrSpaceLine {
  LineText?: string;
  MinTop?: number;
  MaxHeight?: number;
  Words?: OcrSpaceWord[];
}

export interface OcrSpaceParsedResult {
  ParsedText?: string;
  TextOverlay?: {
    Lines?: OcrSpaceLine[];
    HasOverlay?: boolean;
  };
  ErrorMessage?: string;
}

export function parseOcrSpaceOverlay(
  parsedResult: OcrSpaceParsedResult,
  imgWidth?: number,
  imgHeight?: number
): Array<{ text: string; bbox?: BoundingBox }> {
  const lines = parsedResult.TextOverlay?.Lines ?? [];
  const extracted: Array<{ text: string; bbox?: BoundingBox }> = [];

  // Determine effective bounds if caller didn't supply natural dimensions
  let maxX = imgWidth && imgWidth > 0 ? imgWidth : 0;
  let maxY = imgHeight && imgHeight > 0 ? imgHeight : 0;

  if (maxX === 0 || maxY === 0) {
    for (const line of lines) {
      for (const word of line.Words ?? []) {
        const right = (word.Left ?? 0) + (word.Width ?? 0);
        const bottom = (word.Top ?? 0) + (word.Height ?? 0);
        if (right > maxX) maxX = right;
        if (bottom > maxY) maxY = bottom;
      }
    }
  }

  for (const line of lines) {
    const text = (line.LineText ?? '').trim();
    if (!text) continue;

    let bbox: BoundingBox | undefined;
    const words = line.Words ?? [];
    if (words.length > 0 && maxX > 0 && maxY > 0) {
      let minLeft = Infinity;
      let minTop = Infinity;
      let maxRight = 0;
      let maxBottom = 0;

      for (const w of words) {
        const left = w.Left ?? 0;
        const top = w.Top ?? line.MinTop ?? 0;
        const width = w.Width ?? 0;
        const height = w.Height ?? line.MaxHeight ?? 0;
        if (left < minLeft) minLeft = left;
        if (top < minTop) minTop = top;
        if (left + width > maxRight) maxRight = left + width;
        if (top + height > maxBottom) maxBottom = top + height;
      }

      if (Number.isFinite(minLeft) && maxRight > minLeft && maxBottom > minTop) {
        bbox = {
          x: clamp01(minLeft / maxX),
          y: clamp01(minTop / maxY),
          w: clamp01((maxRight - minLeft) / maxX),
          h: clamp01((maxBottom - minTop) / maxY),
        };
      }
    }

    extracted.push({ text, bbox });
  }

  // Fallback to raw ParsedText lines if overlay wasn't returned
  if (extracted.length === 0 && parsedResult.ParsedText) {
    const fallbackLines = parsedResult.ParsedText.split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const lineText of fallbackLines) {
      extracted.push({ text: lineText });
    }
  }

  return extracted;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

async function callOcrSpaceOnce(
  dataUrl: string,
  apiKey: string,
  language: string,
  ocrEngine: '1' | '2'
): Promise<{ parsedResults: OcrSpaceParsedResult[]; errorMessage?: string }> {
  const form = new FormData();
  form.append('base64Image', dataUrl);
  form.append('apikey', apiKey);
  form.append('isOverlayRequired', 'true');
  form.append('scale', 'true');
  form.append('OCREngine', ocrEngine);

  // Engine 2 supports 'auto' for Western languages; Engine 1 requires explicit language code
  if (language === 'auto') {
    if (ocrEngine === '2') {
      form.append('language', 'auto');
    } else {
      form.append('language', 'eng');
    }
  } else {
    form.append('language', language);
  }

  const resp = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    body: form,
  });

  if (!resp.ok) {
    throw new Error(`OCR.space 请求失败 (${resp.status})`);
  }

  const json = (await resp.json()) as {
    IsErroredOnProcessing?: boolean;
    ErrorMessage?: string[] | string;
    ParsedResults?: OcrSpaceParsedResult[];
  };

  const errMsg = Array.isArray(json.ErrorMessage)
    ? json.ErrorMessage.join('; ')
    : json.ErrorMessage;

  if (json.IsErroredOnProcessing && (!json.ParsedResults || json.ParsedResults.length === 0)) {
    return { parsedResults: [], errorMessage: errMsg || 'OCR.space 处理失败' };
  }

  return {
    parsedResults: json.ParsedResults ?? [],
    errorMessage: errMsg,
  };
}

async function translateImageWithOcrSpace(
  dataUrl: string,
  settings: ExtensionSettings,
  targetLang: string,
  naturalWidth?: number,
  naturalHeight?: number
): Promise<ImageTranslationResult> {
  const apiKey = settings.ocrSpaceApiKey.trim() || 'helloworld';
  const approxBytes = estimateBase64Bytes(dataUrl);
  if (approxBytes > 1020 * 1024) {
    throw new Error(
      `图片压缩后仍约 ${Math.round(approxBytes / 1024)}KB，超过 OCR.space 免费版 1MB 限制，建议切换为视觉大模型引擎`
    );
  }

  const lang = settings.ocrSpaceLanguage || 'auto';
  // Engine 1 supports jpn/kor/ara reliably; Engine 2 is better for auto/eng/chs/cht/numbers
  const primaryEngine: '1' | '2' =
    lang === 'jpn' || lang === 'kor' || lang === 'ara' ? '1' : '2';

  let res = await callOcrSpaceOnce(dataUrl, apiKey, lang, primaryEngine);
  let extracted: Array<{ text: string; bbox?: BoundingBox }> = [];

  if (res.parsedResults[0]) {
    extracted = parseOcrSpaceOverlay(res.parsedResults[0], naturalWidth, naturalHeight);
  }

  // Fallback to the alternate engine if primary failed or found nothing
  if (extracted.length === 0) {
    const fallbackEngine: '1' | '2' = primaryEngine === '2' ? '1' : '2';
    const retry = await callOcrSpaceOnce(dataUrl, apiKey, lang, fallbackEngine);
    if (retry.parsedResults[0]) {
      extracted = parseOcrSpaceOverlay(retry.parsedResults[0], naturalWidth, naturalHeight);
      res = retry;
    }
  }

  if (extracted.length === 0) {
    const hint = res.errorMessage
      ? `（OCR.space 提示：${res.errorMessage}）`
      : '（若为中文/日文/韩文图片，请在设置页将 OCR 语言设为对应语种，或改用视觉大模型）';
    return {
      engine: 'ocr-space',
      blocks: [],
      warning: `未在图片中识别到明显文字${hint}`,
    };
  }

  const originals = extracted.map((item) => item.text);
  const translatedList = await translateTexts(originals, settings, {
    sourceLang: 'auto',
    targetLang,
  });

  const blocks: ImageTextBlock[] = extracted.map((item, idx) => ({
    original: item.text,
    translated: translatedList[idx] ?? item.text,
    bbox: item.bbox,
  }));

  return {
    engine: 'ocr-space',
    blocks,
    warning:
      apiKey === 'helloworld'
        ? '当前使用 OCR.space 公共测试 Key，建议在设置页免费申请个人 Key（每月 25,000 次免费额度）'
        : undefined,
  };
}

async function translateImageWithVlm(
  dataUrl: string,
  settings: ExtensionSettings,
  targetLang: string
): Promise<ImageTranslationResult> {
  const config = settings.vlmConfig;
  if (!config.apiKey.trim()) {
    throw new Error('请先在设置页填写视觉大模型 API Key（或切换为免费 OCR.space 引擎）');
  }

  const targetMeta = getLanguageMeta(targetLang);
  const endpoint = `${normalizeBaseUrl(config.baseUrl)}/chat/completions`;

  const prompt = [
    `You are a cross-border e-commerce image OCR and translation assistant.`,
    `Inspect the product image, extract every readable text block (title, selling points, specifications, dimensions, labels, ingredients, warnings), and translate each block accurately into ${targetMeta.englishName} (${targetMeta.label}).`,
    `Return ONLY valid JSON with this exact schema:`,
    `{`,
    `  "summary": "One short sentence summarizing what this product image shows in ${targetMeta.label}",`,
    `  "items": [`,
    `    {`,
    `      "original": "original text on image",`,
    `      "translated": "translated text in ${targetMeta.label}",`,
    `      "category": "卖点|参数|尺码|标题|标签|说明",`,
    `      "bbox": [ymin, xmin, ymax, xmax]`,
    `    }`,
    `  ]`,
    `}`,
    `Rules:`,
    `- bbox coordinates MUST be integers in 0..1000 normalized to image height/width (if unsure of exact location, omit bbox).`,
    `- Keep brand names, SKU/model codes, units, and prices accurate.`,
    `- Merge closely connected lines belonging to the same callout badge into a single item.`,
    `- If there is no readable text in the image, return {"summary": "", "items": []}.`,
  ].join('\n');

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model.trim(),
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`视觉大模型请求失败 (${resp.status}): ${errText.slice(0, 220)}`);
  }

  const json = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content ?? '';
  const { summary, blocks } = parseVlmJsonResponse(content);

  return {
    engine: 'vlm',
    summary,
    blocks,
    warning: blocks.length === 0 ? '未在图片中识别到可读文字' : undefined,
  };
}

export async function translateImage(params: {
  imageUrl?: string;
  imageDataUrl?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  settings: ExtensionSettings;
  targetLang?: string;
  engine?: ImageEngine;
  forceRefresh?: boolean;
}): Promise<ImageTranslationResult> {
  const { settings, imageUrl, naturalWidth, naturalHeight, forceRefresh } = params;
  const engine = params.engine ?? settings.imageEngine;
  const targetLang = params.targetLang ?? settings.targetLang;

  const cacheId = imageUrl || (params.imageDataUrl ? params.imageDataUrl.slice(0, 120) : '');
  const cacheKey = `${engine}|${targetLang}|${settings.ocrSpaceLanguage}|${cacheId}`;

  if (!forceRefresh && cacheId && imageCache.has(cacheKey)) {
    return {
      ...imageCache.get(cacheKey)!,
      fromCache: true,
    };
  }

  let dataUrl = params.imageDataUrl;
  if (!dataUrl) {
    if (!imageUrl) {
      throw new Error('缺少图片地址或图片数据');
    }
    dataUrl = await fetchImageAsDataUrl(imageUrl);
  }

  const result =
    engine === 'vlm'
      ? await translateImageWithVlm(dataUrl, settings, targetLang)
      : await translateImageWithOcrSpace(dataUrl, settings, targetLang, naturalWidth, naturalHeight);

  result.imageUrl = imageUrl;

  if (cacheId && result.blocks.length > 0) {
    setImageCache(cacheKey, result);
  }

  return result;
}
