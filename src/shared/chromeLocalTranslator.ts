import { getLanguageMeta } from './languages';

interface ChromeTranslatorInstance {
  translate(input: string): Promise<string>;
  destroy?: () => void;
}

interface ChromeTranslatorCreateOptions {
  sourceLanguage: string;
  targetLanguage: string;
  monitor?: (m: EventTarget) => void;
}

interface ChromeTranslatorAPI {
  availability(options: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create(options: ChromeTranslatorCreateOptions): Promise<ChromeTranslatorInstance>;
}

interface ChromeLanguageDetectorAPI {
  availability(): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create(): Promise<{
    detect(text: string): Promise<Array<{ detectedLanguage?: string; confidence?: number }>>;
  }>;
}

function getTranslatorApi(): ChromeTranslatorAPI | null {
  const g = globalThis as unknown as {
    Translator?: ChromeTranslatorAPI;
    ai?: { translator?: ChromeTranslatorAPI };
  };
  if (g.Translator && typeof g.Translator.create === 'function') {
    return g.Translator;
  }
  if (g.ai?.translator && typeof g.ai.translator.create === 'function') {
    return g.ai.translator;
  }
  return null;
}

function getLanguageDetectorApi(): ChromeLanguageDetectorAPI | null {
  const g = globalThis as unknown as {
    LanguageDetector?: ChromeLanguageDetectorAPI;
  };
  if (g.LanguageDetector && typeof g.LanguageDetector.create === 'function') {
    return g.LanguageDetector;
  }
  return null;
}

export function isChromeLocalTranslatorSupported(): boolean {
  return getTranslatorApi() !== null;
}

export function toChromeBcp47(code: string): string {
  if (code === 'auto') return 'auto';
  return getLanguageMeta(code).chromeCode;
}

export function guessSourceLanguageHeuristic(sampleText: string, targetBcp47: string): string {
  const text = sampleText.trim();
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u0400-\u04ff]/.test(text)) return 'ru';
  if (/[\u0600-\u06ff]/.test(text)) return 'ar';
  if (/[\u0e00-\u0e7f]/.test(text)) return 'th';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  // Default for Latin script (Alibaba / Amazon English pages)
  return targetBcp47 === 'en' ? 'zh' : 'en';
}

const translatorPool = new Map<string, Promise<ChromeTranslatorInstance>>();

async function resolveSourceLanguage(
  sampleText: string,
  sourceLang: string,
  targetBcp47: string
): Promise<string> {
  if (sourceLang !== 'auto') {
    return toChromeBcp47(sourceLang);
  }

  const detectorApi = getLanguageDetectorApi();
  if (detectorApi) {
    try {
      const avail = await detectorApi.availability();
      if (avail === 'available') {
        const detector = await detectorApi.create();
        const detected = await detector.detect(sampleText.slice(0, 500));
        const top = detected[0]?.detectedLanguage;
        if (top && top !== 'und') {
          return top;
        }
      }
    } catch {
      // Fallback to heuristic
    }
  }

  return guessSourceLanguageHeuristic(sampleText, targetBcp47);
}

async function getOrCreateTranslator(
  sourceLanguage: string,
  targetLanguage: string,
  onProgress?: (percent: number) => void
): Promise<ChromeTranslatorInstance> {
  const api = getTranslatorApi();
  if (!api) {
    throw new Error(
      '当前浏览器不支持 Chrome 原生本地离线翻译：请升级到 Chrome 138+，或在地址栏打开 chrome://flags/#translation-api 启用后重启浏览器'
    );
  }

  const key = `${sourceLanguage}->${targetLanguage}`;
  const existing = translatorPool.get(key);
  if (existing) {
    return existing;
  }

  const createPromise = (async () => {
    const availability = await api.availability({ sourceLanguage, targetLanguage });
    if (availability === 'unavailable') {
      throw new Error(
        `Chrome 本地离线翻译暂不支持语言对（${sourceLanguage} → ${targetLanguage}），请改用百度翻译或大模型 API`
      );
    }

    return api.create({
      sourceLanguage,
      targetLanguage,
      monitor(m) {
        if (!onProgress) return;
        m.addEventListener('downloadprogress', (evt: Event) => {
          const e = evt as unknown as { loaded?: number; total?: number };
          if (typeof e.loaded === 'number') {
            const ratio = e.total && e.total > 0 ? e.loaded / e.total : e.loaded;
            const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
            onProgress(pct);
          }
        });
      },
    });
  })();

  translatorPool.set(key, createPromise);
  try {
    return await createPromise;
  } catch (err) {
    translatorPool.delete(key);
    throw err;
  }
}

export async function checkChromeLocalAvailability(
  sourceLang: string,
  targetLang: string
): Promise<{
  supported: boolean;
  status: 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported';
  pair: string;
}> {
  const api = getTranslatorApi();
  const targetBcp47 = toChromeBcp47(targetLang);
  const sourceBcp47 =
    sourceLang === 'auto' ? (targetBcp47 === 'en' ? 'zh' : 'en') : toChromeBcp47(sourceLang);
  const pair = `${sourceBcp47} → ${targetBcp47}`;

  if (!api) {
    return { supported: false, status: 'unsupported', pair };
  }

  try {
    const status = await api.availability({
      sourceLanguage: sourceBcp47,
      targetLanguage: targetBcp47,
    });
    return { supported: true, status, pair };
  } catch {
    return { supported: true, status: 'unavailable', pair };
  }
}

export async function translateTextsChromeLocal(
  texts: string[],
  sourceLang: string,
  targetLang: string,
  onProgress?: (percent: number) => void
): Promise<string[]> {
  if (texts.length === 0) return [];
  const targetBcp47 = toChromeBcp47(targetLang);
  const combinedSample = texts.slice(0, 6).join(' ');
  const sourceBcp47 = await resolveSourceLanguage(combinedSample, sourceLang, targetBcp47);

  if (sourceBcp47 === targetBcp47) {
    return [...texts];
  }

  const translator = await getOrCreateTranslator(sourceBcp47, targetBcp47, onProgress);
  const out: string[] = [];
  for (const item of texts) {
    if (!item.trim()) {
      out.push(item);
      continue;
    }
    out.push(await translator.translate(item));
  }
  return out;
}
