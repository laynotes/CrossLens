import type { ExtensionSettings } from './types';

export const SETTINGS_KEY = 'crosslens_settings_v1';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  sourceLang: 'auto',
  targetLang: 'zh-CN',
  textEngine: 'chrome-local',
  displayMode: 'bilingual',
  baiduConfig: {
    appId: '',
    secretKey: '',
  },
  imageEngine: 'ocr-space',
  // OCR.space official public demo key so users can test immediately;
  // free personal keys (25,000 req/month) can be registered at ocr.space/ocrapi/freekey
  ocrSpaceApiKey: 'helloworld',
  ocrSpaceLanguage: 'auto',
  imageDisplayMode: 'both',
  showImageHoverButton: true,
  showSelectionButton: true,
  minImageSize: 120,
  autoTranslateDynamic: true,
};

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const stored = result[SETTINGS_KEY] as Partial<ExtensionSettings> | undefined;
  if (!stored) return { ...DEFAULT_SETTINGS };

  const rawTextEngine = stored.textEngine as string | undefined;
  const validTextEngines = new Set(['chrome-local', 'google-free', 'baidu']);
  const textEngine = (
    rawTextEngine && validTextEngines.has(rawTextEngine) ? rawTextEngine : 'chrome-local'
  ) as ExtensionSettings['textEngine'];

  const rawImageEngine = stored.imageEngine as string | undefined;
  const validImageEngines = new Set(['ocr-space', 'baidu-pic']);
  const imageEngine = (
    rawImageEngine && validImageEngines.has(rawImageEngine) ? rawImageEngine : 'ocr-space'
  ) as ExtensionSettings['imageEngine'];

  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    textEngine,
    imageEngine,
    baiduConfig: {
      ...DEFAULT_SETTINGS.baiduConfig,
      ...(stored.baiduConfig ?? {}),
    },
  };
}

export async function saveSettings(
  partial: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = {
    ...current,
    ...partial,
    baiduConfig: {
      ...current.baiduConfig,
      ...(partial.baiduConfig ?? {}),
    },
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}
