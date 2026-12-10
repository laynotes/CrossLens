import { getLanguageMeta } from '../shared/languages';
import type {
  BoundingBox,
  ExtensionSettings,
  ImageEngine,
  ImageTextBlock,
  ImageTranslationResult,
} from '../shared/types';
import { fetchImageAsDataUrl } from './imageFetcher';
import { md5, md5Bytes } from './md5';
import { translateTexts } from './textTranslator';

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

  if (language === 'auto') {
    form.append('language', ocrEngine === '2' ? 'auto' : 'eng');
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
      `图片压缩后仍约 ${Math.round(approxBytes / 1024)}KB，超过 OCR.space 免费版 1MB 限制，建议切换为百度图片翻译`
    );
  }

  const lang = settings.ocrSpaceLanguage || 'auto';
  const primaryEngine: '1' | '2' =
    lang === 'jpn' || lang === 'kor' || lang === 'ara' ? '1' : '2';

  let res = await callOcrSpaceOnce(dataUrl, apiKey, lang, primaryEngine);
  let extracted: Array<{ text: string; bbox?: BoundingBox }> = [];

  if (res.parsedResults[0]) {
    extracted = parseOcrSpaceOverlay(res.parsedResults[0], naturalWidth, naturalHeight);
  }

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
      : '（若为中文/日文/韩文图片，请在设置页将 OCR 语言设为对应语种，或改用百度图片翻译）';
    return {
      engine: 'ocr-space',
      blocks: [],
      warning: `未在图片中识别到明显文字${hint}`,
    };
  }

  const originals = extracted.map((item) => item.text);
  let translatedList: string[] = originals;
  let pendingLocalTranslate = false;

  if (settings.textEngine === 'chrome-local') {
    pendingLocalTranslate = true;
  } else {
    translatedList = await translateTexts(originals, settings, {
      sourceLang: 'auto',
      targetLang,
    });
  }

  const blocks: ImageTextBlock[] = extracted.map((item, idx) => ({
    original: item.text,
    translated: translatedList[idx] ?? item.text,
    bbox: item.bbox,
  }));

  return {
    engine: 'ocr-space',
    blocks,
    pendingLocalTranslate,
    warning:
      apiKey === 'helloworld'
        ? '当前使用 OCR.space 公共测试 Key，建议在设置页免费申请个人 Key（每月 25,000 次免费额度）'
        : undefined,
  };
}

export interface BaiduPicContentItem {
  src?: string;
  dst?: string;
  rect?: string;
}

export interface BaiduPicApiResponse {
  error_code?: string | number;
  error_msg?: string;
  data?: {
    from?: string;
    to?: string;
    content?: BaiduPicContentItem[];
    sumSrc?: string;
    sumDst?: string;
    pasteImg?: string;
  };
}

export function parseBaiduPictureResponse(
  json: BaiduPicApiResponse,
  imgWidth?: number,
  imgHeight?: number
): { blocks: ImageTextBlock[]; translatedImageDataUrl?: string; summary?: string } {
  const content = json.data?.content ?? [];
  const blocks: ImageTextBlock[] = [];

  for (const item of content) {
    const original = (item.src ?? '').trim();
    const translated = (item.dst ?? '').trim();
    if (!original && !translated) continue;

    let bbox: BoundingBox | undefined;
    if (item.rect && imgWidth && imgHeight && imgWidth > 0 && imgHeight > 0) {
      const nums = item.rect
        .trim()
        .split(/\s+/)
        .map((n) => Number(n));
      if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
        const [left, top, width, height] = nums;
        if (width > 0 && height > 0) {
          bbox = {
            x: clamp01(left / imgWidth),
            y: clamp01(top / imgHeight),
            w: clamp01(width / imgWidth),
            h: clamp01(height / imgHeight),
          };
        }
      }
    }

    blocks.push({
      original: original || translated,
      translated: translated || original,
      bbox,
    });
  }

  let translatedImageDataUrl: string | undefined;
  const rawPaste = json.data?.pasteImg?.trim();
  if (rawPaste) {
    translatedImageDataUrl = rawPaste.startsWith('data:image/')
      ? rawPaste
      : `data:image/jpeg;base64,${rawPaste}`;
  }

  const summary =
    blocks.length > 0
      ? `百度图片翻译完成：已识别并重绘 ${blocks.length} 处图片文案。`
      : undefined;

  return { blocks, translatedImageDataUrl, summary };
}

function dataUrlToBinary(dataUrl: string): { bytes: Uint8Array; mime: string; ext: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  const mime = match ? match[1] : 'image/jpeg';
  const b64 = match ? match[2] : dataUrl;
  const binaryStr = atob(b64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const ext = mime.includes('png') ? 'png' : 'jpg';
  return { bytes, mime, ext };
}

const BAIDU_PIC_ERROR_MAP: Record<string, string> = {
  '52001': '百度图片翻译请求超时，请重试',
  '52002': '百度图片翻译系统错误，请稍后重试',
  '52003': '未授权用户：请检查百度翻译 APP ID 是否正确',
  '54001': '签名错误：请检查百度翻译密钥 (Secret Key) 是否正确',
  '54003': '访问频率受限 (QPS)，请稍等 1 秒重试',
  '54004': '百度翻译账户余额不足或图片翻译免费额度已用完',
  '58002': '尚未开通「图片翻译」服务：请前往百度翻译控制台开通图片翻译 API（复用同一个 APP ID）',
  '69001': '图片上传或格式异常',
  '69002': '图片文字识别失败，请换清晰一点的图片重试',
  '69003': '图片内容识别失败',
  '69004': '图片中未识别到可翻译文字',
  '69005': '图片体积超过百度限制（4MB）',
  '69006': '不支持该图片格式（仅支持 JPG/PNG）',
};

async function translateImageWithBaiduPic(
  dataUrl: string,
  settings: ExtensionSettings,
  targetLang: string,
  naturalWidth?: number,
  naturalHeight?: number
): Promise<ImageTranslationResult> {
  const appId = settings.baiduConfig.appId.trim();
  const secretKey = settings.baiduConfig.secretKey.trim();
  if (!appId || !secretKey) {
    throw new Error('请先在设置页填写百度翻译的 APP ID 和密钥（文字翻译与图片翻译共用同一套密钥）');
  }

  const { bytes, mime, ext } = dataUrlToBinary(dataUrl);
  if (bytes.length > 3.9 * 1024 * 1024) {
    throw new Error('图片体积超过百度图片翻译 4MB 限制');
  }

  const from = getLanguageMeta(settings.sourceLang).baiduCode;
  const to = getLanguageMeta(targetLang).baiduCode;
  const salt = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const cuid = 'APICUID';
  const mac = 'mac';
  const version = '3';
  const imageMd5 = md5Bytes(bytes);
  const sign = md5(appId + imageMd5 + salt + cuid + mac + secretKey);

  const form = new FormData();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  form.append('image', blob, `image.${ext}`);
  form.append('from', from);
  form.append('to', to);
  form.append('appid', appId);
  form.append('salt', salt);
  form.append('cuid', cuid);
  form.append('mac', mac);
  form.append('version', version);
  form.append('paste', '1');
  form.append('sign', sign);

  const resp = await fetch('https://fanyi-api.baidu.com/api/trans/sdk/picture', {
    method: 'POST',
    body: form,
  });

  if (!resp.ok) {
    throw new Error(`百度图片翻译 HTTP 请求失败 (${resp.status})`);
  }

  const json = (await resp.json()) as BaiduPicApiResponse;
  const code = String(json.error_code ?? '0');

  if (code === '69004') {
    return {
      engine: 'baidu-pic',
      blocks: [],
      warning: '百度图片翻译未在图片中识别到可读文字',
    };
  }

  if (code !== '0') {
    throw new Error(
      BAIDU_PIC_ERROR_MAP[code] ||
        `百度图片翻译错误 (${code}): ${json.error_msg || '未知错误'}`
    );
  }

  const { blocks, translatedImageDataUrl, summary } = parseBaiduPictureResponse(
    json,
    naturalWidth,
    naturalHeight
  );

  return {
    engine: 'baidu-pic',
    blocks,
    translatedImageDataUrl,
    summary,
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
    engine === 'baidu-pic'
      ? await translateImageWithBaiduPic(
          dataUrl,
          settings,
          targetLang,
          naturalWidth,
          naturalHeight
        )
      : await translateImageWithOcrSpace(
          dataUrl,
          settings,
          targetLang,
          naturalWidth,
          naturalHeight
        );

  result.imageUrl = imageUrl;

  if (cacheId && result.blocks.length > 0) {
    setImageCache(cacheKey, result);
  }

  return result;
}
